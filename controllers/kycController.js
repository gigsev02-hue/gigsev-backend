
const { Readable } = require("stream");
const Rider = require("../models/Rider");
const { getGoogleDriveClient } = require("../config/googleDrive");

const ROOT_FOLDER_NAME = "GIGSEV KYC";

const DOCUMENT_FIELDS = [
  "aadhaar",
  "pan",
  "addressProof",
];

// Find or create a folder created by this application.
const findOrCreateFolder = async (drive, name, parentId = null) => {
  const escapedName = name.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

  let query = [
    "mimeType = 'application/vnd.google-apps.folder'",
    "trashed = false",
    `name = '${escapedName}'`,
  ].join(" and ");

  if (parentId) {
    query += ` and '${parentId}' in parents`;
  } else {
    query += " and 'root' in parents";
  }

  const response = await drive.files.list({
    q: query,
    fields: "files(id,name)",
    pageSize: 100,
  });

  if (response.data.files?.length) {
    return response.data.files[0].id;
  }

  const created = await drive.files.create({
    requestBody: {
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    },
    fields: "id,name",
  });

  return created.data.id;
};

// Upload one file to Google Drive.
const uploadFileToDrive = async (drive, file, folderId, riderId, type) => {
  const safeExtension = file.originalname
    .split(".")
    .pop()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  const fileName = `${type}_${Date.now()}.${safeExtension}`;

  const response = await drive.files.create({
    requestBody: {
      name: fileName,
      mimeType: file.mimetype,
      parents: [folderId],
      description: `GIGSEV KYC document for rider ${riderId}`,
    },
    media: {
      mimeType: file.mimetype,
      body: Readable.from(file.buffer),
    },
    fields: "id,name,mimeType",
  });

  // No public permission is created.
  return response.data.id;
};

// Upload all three KYC documents.
exports.uploadKycDocuments = async (req, res) => {
  const uploadedFileIds = [];

  try {
    const rider = await Rider.findById(req.user.riderId);

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider not found",
      });
    }

    if (rider.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active",
      });
    }

    // Verify security deposit payment status from database.
    if (rider.registrationPayment?.status !== "paid") {
      return res.status(403).json({
        success: false,
        message: "Please complete your ₹2,500 security deposit payment first",
      });
    }

    const files = req.files || {};

    for (const field of DOCUMENT_FIELDS) {
      if (!files[field] || files[field].length !== 1) {
        return res.status(400).json({
          success: false,
          message: `Please upload ${field} document`,
        });
      }
    }

    if (rider.kyc?.status === "verified") {
      return res.status(409).json({
        success: false,
        message: "Your KYC is already verified",
      });
    }

    const drive = getGoogleDriveClient();

    // Create/find the main GIGSEV KYC folder.
    const rootFolderId = await findOrCreateFolder(
      drive,
      ROOT_FOLDER_NAME
    );

    // Each rider gets a separate folder.
    const riderFolderName = `Rider_${String(rider._id)}`;

    const riderFolderId = await findOrCreateFolder(
      drive,
      riderFolderName,
      rootFolderId
    );

    const documentIds = {};

    for (const field of DOCUMENT_FIELDS) {
      const file = files[field][0];

      const fileId = await uploadFileToDrive(
        drive,
        file,
        riderFolderId,
        rider._id,
        field
      );

      uploadedFileIds.push(fileId);
      documentIds[field] = fileId;
    }

    // Store private Google Drive file IDs, not public URLs.
    rider.kyc.aadhaarDocument = documentIds.aadhaar;
    rider.kyc.panDocument = documentIds.pan;
    rider.kyc.addressProof = documentIds.addressProof;
    rider.kyc.status = "pending";
    rider.kyc.remarks = "";
    rider.kyc.reviewedAt = null;

    await rider.save();

    return res.status(200).json({
      success: true,
      message: "KYC documents uploaded successfully. Waiting for Fleet Team verification.",
      kyc: {
        status: rider.kyc.status,
        remarks: rider.kyc.remarks,
      },
    });
  } catch (error) {
    console.error("KYC Upload Error:", error);

    // Best-effort cleanup if the upload did not complete.
    if (uploadedFileIds.length > 0) {
      try {
        const drive = getGoogleDriveClient();

        await Promise.all(
          uploadedFileIds.map((fileId) =>
            drive.files.delete({ fileId }).catch(() => null)
          )
        );
      } catch (cleanupError) {
        console.error("KYC cleanup error:", cleanupError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to upload KYC documents. Please try again.",
    });
  }
};
