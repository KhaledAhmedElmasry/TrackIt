/**
 * Zod Schemas for Authentication, Passwords, Recovery Codes, and Key API Inputs
 */

import { z } from "zod";

export const signupSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("This is not an email address.")
    .max(255, "This email address is too long."),
  password: z
    .string()
    .min(8, "Your password needs 8 characters or more.")
    .max(128, "A password has 128 characters at most.")
    .regex(/[A-Za-z]/, "Your password needs a letter.")
    .regex(/[0-9]/, "Your password needs a number."),
  username: z
    .string()
    .trim()
    .min(2, "A name needs 2 characters or more.")
    .max(30, "A name has 30 characters at most.")
    .optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("This is not an email address."),
  // Capped so oversized inputs cannot be fed to scrypt
  password: z.string().min(1, "Type your password.").max(128, "The email or the password is not right."),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(32, "This link is not complete. Open it from the email again."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("This is not an email address."),
});

export const resetPasswordWithTokenSchema = z.object({
  token: z.string().trim().min(32, "This link is not complete. Open it from the email again."),
  newPassword: z
    .string()
    .min(8, "Your password needs 8 characters or more.")
    .max(128, "A password has 128 characters at most.")
    .regex(/[A-Za-z]/, "Your password needs a letter.")
    .regex(/[0-9]/, "Your password needs a number."),
});

export const resetPasswordWithRecoveryCodeSchema = z.object({
  email: z.string().trim().toLowerCase().email("This is not an email address."),
  recoveryCode: z
    .string()
    .trim()
    .min(10, "This is not a recovery code. One looks like XXXX-XXXX-XXXX.")
    .max(20, "This is not a recovery code. One looks like XXXX-XXXX-XXXX."),
  newPassword: z
    .string()
    .min(8, "Your password needs 8 characters or more.")
    .max(128, "A password has 128 characters at most.")
    .regex(/[A-Za-z]/, "Your password needs a letter.")
    .regex(/[0-9]/, "Your password needs a number."),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Type your password.").max(128),
});

export const newRecoveryCodesSchema = z.object({
  password: z.string().min(1, "Type your password.").max(128, "This password is not right."),
});

export const saveKeySchema = z.object({
  keyType: z.enum(["tmdb"]),
  key: z
    .string()
    .trim()
    .min(8, "API key must be at least 8 characters long")
    .max(1024, "API key is too long"),
});

export const deleteKeySchema = z.object({
  keyType: z.enum(["tmdb"]),
});

