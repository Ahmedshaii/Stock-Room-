import { Router } from "express";
import { requireVerifiedFirebaseUser } from "../lib/firebase-auth.js";

const router = Router();

router.post("/auth/sync", requireVerifiedFirebaseUser, async (req, res) => {
  const user = req.firebaseUser;
  const fullName =
    typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";

  if (!user?.email || !user.phoneNumber || !fullName || fullName.length > 100) {
    return res.status(400).json({ success: false, error: "Valid name and verified account details are required" });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(503).json({ success: false, error: "User service is temporarily unavailable" });
  }

  try {
    const { db, usersTable } = await import("@workspace/db");
    const values = {
      firebaseUid: user.uid,
      fullName,
      email: user.email.toLowerCase(),
      emailVerified: true,
      phoneNumber: user.phoneNumber,
      phoneVerified: true,
      updatedAt: new Date(),
    };

    const [profile] = await db.insert(usersTable)
      .values(values)
      .onConflictDoUpdate({
        target: usersTable.firebaseUid,
        set: {
          fullName: values.fullName,
          email: values.email,
          emailVerified: true,
          phoneNumber: values.phoneNumber,
          phoneVerified: true,
          updatedAt: values.updatedAt,
        },
      })
      .returning({
        id: usersTable.id,
        fullName: usersTable.fullName,
        email: usersTable.email,
        phoneNumber: usersTable.phoneNumber,
        emailVerified: usersTable.emailVerified,
        phoneVerified: usersTable.phoneVerified,
      });

    return res.json({ success: true, user: profile });
  } catch (error) {
    console.error("User profile sync failed:", error);
    return res.status(409).json({
      success: false,
      error: "Could not save profile. The email or phone may already belong to another account.",
    });
  }
});

export default router;
