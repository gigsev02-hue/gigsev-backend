
const crypto = require("crypto");
const Razorpay = require("razorpay");
const mongoose = require("mongoose");

const Rider = require("../models/Rider");
const Payment = require("../models/Payment");

const REGISTRATION_AMOUNT = 250000; // ₹2,500 in paise
const CURRENCY = "INR";

let razorpayInstance = null;

const getRazorpay = () => {
  if (razorpayInstance) return razorpayInstance;

  if (
    !process.env.RAZORPAY_KEY_ID ||
    !process.env.RAZORPAY_KEY_SECRET
  ) {
    throw new Error("Razorpay credentials are missing");
  }

  razorpayInstance = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });

  return razorpayInstance;
};

const verifyRazorpayPayment = async (
  paymentId,
  expectedPaymentLinkId,
  expectedReferenceId
) => {
  if (!paymentId) {
    throw new Error("Razorpay payment ID is missing");
  }

  const razorpay = getRazorpay();

  const payment = await razorpay.payments.fetch(paymentId);

  if (payment.status !== "captured") {
    throw new Error("Payment is not captured by Razorpay");
  }

  if (Number(payment.amount) !== REGISTRATION_AMOUNT) {
    throw new Error("Incorrect payment amount");
  }

  if (payment.currency !== CURRENCY) {
    throw new Error("Incorrect payment currency");
  }

  if (
    expectedPaymentLinkId &&
    payment.payment_link_id &&
    payment.payment_link_id !== expectedPaymentLinkId
  ) {
    throw new Error("Payment Link ID mismatch");
  }

  if (
    expectedReferenceId &&
    payment.notes?.referenceId &&
    payment.notes.referenceId !== expectedReferenceId
  ) {
    throw new Error("Payment reference mismatch");
  }

  return payment;
};

const confirmRegistrationPayment = async (
  paymentRecord,
  razorpayPaymentId
) => {
  const session = await mongoose.startSession();

  try {
    let confirmedPayment;

    await session.withTransaction(async () => {
      const currentPayment = await Payment.findById(
        paymentRecord._id
      ).session(session);

      if (!currentPayment) {
        throw new Error("Payment record not found");
      }

      if (
        currentPayment.purpose !== "registration" ||
        Number(currentPayment.amount) !== REGISTRATION_AMOUNT ||
        currentPayment.currency !== CURRENCY
      ) {
        throw new Error("Invalid registration payment record");
      }

      const verifiedPayment = await verifyRazorpayPayment(
        razorpayPaymentId,
        currentPayment.paymentLinkId,
        currentPayment.referenceId
      );

      if (
        currentPayment.status === "paid" &&
        currentPayment.razorpayPaymentId === razorpayPaymentId
      ) {
        confirmedPayment = currentPayment;
        return;
      }

      if (
        currentPayment.status === "paid" &&
        currentPayment.razorpayPaymentId !== razorpayPaymentId
      ) {
        throw new Error("Payment already confirmed with another transaction");
      }

      const rider = await Rider.findById(
        currentPayment.riderId
      ).session(session);

      if (!rider) {
        throw new Error("Rider not found");
      }

      currentPayment.status = "paid";
      currentPayment.razorpayPaymentId =
        verifiedPayment.id;
      currentPayment.paidAt = new Date();

      await currentPayment.save({ session });

      rider.registrationPayment = {
        ...(rider.registrationPayment?.toObject?.() || {}),
        amount: REGISTRATION_AMOUNT,
        status: "paid",
        transactionId: verifiedPayment.id,
        paymentLinkId: currentPayment.paymentLinkId,
        referenceId: currentPayment.referenceId,
        paidAt: new Date(),
      };

      await rider.save({ session });

      confirmedPayment = currentPayment;
    });

    return confirmedPayment;
  } finally {
    await session.endSession();
  }
};

// CREATE REGISTRATION PAYMENT LINK
exports.createRegistrationPaymentLink = async (req, res) => {
  try {
    const riderId = req.user.riderId;

    const rider = await Rider.findById(riderId);

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider not found",
      });
    }

    if (rider.accountStatus === "inactive") {
      return res.status(403).json({
        success: false,
        message: "Rider account is inactive",
      });
    }

    const razorpay = getRazorpay();

    let existingPayment = await Payment.findOne({
      riderId,
      purpose: "registration",
    }).sort({ createdAt: -1 });

    // Do not trust MongoDB paid status alone.
    if (existingPayment?.status === "paid") {
      try {
        await verifyRazorpayPayment(
          existingPayment.razorpayPaymentId,
          existingPayment.paymentLinkId,
          existingPayment.referenceId
        );

        return res.status(200).json({
          success: true,
          alreadyPaid: true,
          message: "Registration payment already verified",
        });
      } catch (error) {
        console.error(
          "Existing payment verification failed:",
          error.message
        );

        return res.status(409).json({
          success: false,
          message:
            "Existing payment record could not be verified. Please contact support.",
        });
      }
    }

    // Reuse an existing active payment link.
    if (existingPayment?.paymentLinkId) {
      try {
        const link = await razorpay.paymentLink.fetch(
          existingPayment.paymentLinkId
        );

        if (
          link.status === "paid" &&
          Number(link.amount_paid) === REGISTRATION_AMOUNT
        ) {
          const paymentId =
            link.payments?.[0]?.payment_id ||
            link.payment_id;

          if (paymentId) {
            await confirmRegistrationPayment(
              existingPayment,
              paymentId
            );

            return res.status(200).json({
              success: true,
              alreadyPaid: true,
              message: "Registration payment verified",
            });
          }
        }

        if (
          link.status === "created" ||
          link.status === "partially_paid"
        ) {
          return res.status(200).json({
            success: true,
            paymentLink: link.short_url,
            payment: {
              paymentLink: link.short_url,
            },
            message: "Existing payment link available",
          });
        }
      } catch (error) {
        console.error(
          "Existing payment link check:",
          error.message
        );
      }
    }

    const referenceId = `GIGSEV_REG_${rider._id}_${Date.now()}`;

    const paymentRecord = await Payment.create({
      riderId,
      purpose: "registration",
      amount: REGISTRATION_AMOUNT,
      currency: CURRENCY,
      referenceId,
      status: "created",
    });

    const link = await razorpay.paymentLink.create({
      amount: REGISTRATION_AMOUNT,
      currency: CURRENCY,
      accept_partial: false,
      reference_id: referenceId,
      description: "GIGSEV Rider Registration Payment",
      notes: {
        riderId: String(rider._id),
        referenceId,
        purpose: "registration",
      },
      notify: {
        sms: false,
        email: false,
      },
      reminder_enable: false,
    });

    paymentRecord.paymentLinkId = link.id;
    paymentRecord.paymentUrl = link.short_url;

    await paymentRecord.save();

    return res.status(201).json({
      success: true,
      paymentLink: link.short_url,
      payment: {
        paymentLink: link.short_url,
      },
      message: "Registration payment link created",
    });
  } catch (error) {
    console.error("Create Registration Payment Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create registration payment link",
      error: error.message,
    });
  }
};

// CHECK REGISTRATION PAYMENT STATUS
exports.getRegistrationPaymentStatus = async (req, res) => {
  try {
    const riderId = req.user.riderId;

    const paymentRecord = await Payment.findOne({
      riderId,
      purpose: "registration",
    }).sort({ createdAt: -1 });

    if (!paymentRecord) {
      return res.status(200).json({
        success: true,
        paid: false,
        status: "pending",
        message: "No registration payment found",
      });
    }

    // Always verify paid records against Razorpay.
    if (
      paymentRecord.status === "paid" &&
      paymentRecord.razorpayPaymentId
    ) {
      try {
        await verifyRazorpayPayment(
          paymentRecord.razorpayPaymentId,
          paymentRecord.paymentLinkId,
          paymentRecord.referenceId
        );

        return res.status(200).json({
          success: true,
          paid: true,
          status: "paid",
          message: "Payment verified successfully",
        });
      } catch (error) {
        console.error(
          "Stored payment verification failed:",
          error.message
        );

        return res.status(409).json({
          success: false,
          paid: false,
          status: "verification_failed",
          message: "Payment verification failed. Contact support.",
        });
      }
    }

    if (!paymentRecord.paymentLinkId) {
      return res.status(200).json({
        success: true,
        paid: false,
        status: paymentRecord.status,
      });
    }

    const razorpay = getRazorpay();

    const link = await razorpay.paymentLink.fetch(
      paymentRecord.paymentLinkId
    );

    if (
      link.status === "paid" &&
      Number(link.amount_paid) === REGISTRATION_AMOUNT
    ) {
      const paymentId =
        link.payments?.[0]?.payment_id ||
        link.payment_id;

      if (paymentId) {
        await confirmRegistrationPayment(
          paymentRecord,
          paymentId
        );

        return res.status(200).json({
          success: true,
          paid: true,
          status: "paid",
          message: "Payment verified successfully",
        });
      }
    }

    return res.status(200).json({
      success: true,
      paid: false,
      status: paymentRecord.status,
      razorpayStatus: link.status,
      message: "Payment is not yet verified",
    });
  } catch (error) {
    console.error("Payment Status Error:", error);

    return res.status(500).json({
      success: false,
      paid: false,
      message: "Unable to verify payment status",
    });
  }
};

// RAZORPAY WEBHOOK
exports.handleRazorpayWebhook = async (req, res) => {
  try {
    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      return res.status(500).json({
        success: false,
        message: "Webhook secret is missing",
      });
    }

    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook request body",
      });
    }

    const signature = req.headers["x-razorpay-signature"];

    if (!signature) {
      return res.status(400).json({
        success: false,
        message: "Webhook signature missing",
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(req.body)
      .digest("hex");

    const received = Buffer.from(signature, "hex");
    const expected = Buffer.from(expectedSignature, "hex");

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    const event = JSON.parse(req.body.toString("utf8"));

    if (event.event !== "payment_link.paid") {
      return res.status(200).json({
        success: true,
        message: "Event ignored",
      });
    }

    const eventId = req.headers["x-razorpay-event-id"];

    const linkEntity =
      event.payload?.payment_link?.entity;

    const paymentEntity =
      event.payload?.payment?.entity;

    const paymentLinkId = linkEntity?.id;
    const paymentId = paymentEntity?.id;

    if (!paymentLinkId || !paymentId) {
      return res.status(400).json({
        success: false,
        message: "Payment details missing in webhook",
      });
    }

    if (
      Number(linkEntity.amount) !== REGISTRATION_AMOUNT ||
      Number(linkEntity.amount_paid) !== REGISTRATION_AMOUNT ||
      linkEntity.currency !== CURRENCY
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment amount or currency",
      });
    }

    const paymentRecord = await Payment.findOne({
      paymentLinkId,
      purpose: "registration",
    });

    if (!paymentRecord) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found",
      });
    }

    if (
      eventId &&
      paymentRecord.webhookEventIds?.includes(eventId)
    ) {
      return res.status(200).json({
        success: true,
        message: "Webhook already processed",
      });
    }

    await confirmRegistrationPayment(
      paymentRecord,
      paymentId
    );

    if (eventId) {
      await Payment.updateOne(
        { _id: paymentRecord._id },
        { $addToSet: { webhookEventIds: eventId } }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Registration payment verified",
    });
  } catch (error) {
    console.error("Razorpay Webhook Error:", error);

    return res.status(500).json({
      success: false,
      message: "Webhook processing failed",
    });
  }
};
