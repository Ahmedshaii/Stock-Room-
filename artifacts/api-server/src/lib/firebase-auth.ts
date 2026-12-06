import type { Request, RequestHandler } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getFirebaseAdminAuth } from "./firebase-admin.js";

declare global {
  namespace Express {
    interface Request {
      firebaseUser?: {
        uid: string;
        email: string | undefined;
        phoneNumber: string;
      };
    }
  }
}

export const requireVerifiedFirebaseUser: RequestHandler = async (
  req: Request,
  res,
  next,
) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  let adminAuth;

  try {
    adminAuth = getFirebaseAdminAuth();
  } catch (error) {
    console.error("Firebase Admin configuration error:", error);
    res.status(503).json({ error: "Authentication service unavailable" });
    return;
  }

  let decoded: DecodedIdToken;

  try {
    const token = authorization.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: "Invalid authentication token" });
      return;
    }

    decoded = await adminAuth.verifyIdToken(token, true);
  } catch {
    res.status(401).json({ error: "Invalid or expired authentication token" });
    return;
  }

  if (decoded.email_verified !== true || !decoded.phone_number) {
    res.status(403).json({
      error: "Verified email and phone number are required",
      emailVerified: decoded.email_verified === true,
      phoneVerified: Boolean(decoded.phone_number),
    });
    return;
  }

  req.firebaseUser = {
    uid: decoded.uid,
    email: decoded.email,
    phoneNumber: decoded.phone_number,
  };

  next();
};
