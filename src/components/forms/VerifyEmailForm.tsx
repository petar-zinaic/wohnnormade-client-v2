"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/common";
import { getErrorMessage } from "@/utils/api";

const RESEND_COOLDOWN_SECONDS = 60;
const CODE_LENGTH = 6;

interface VerifyEmailFormProps {
  email: string;
  onVerified: () => void;
  onBack: () => void;
  backLabel: string;
}

export default function VerifyEmailForm({
  email,
  onVerified,
  onBack,
  backLabel,
}: VerifyEmailFormProps) {
  const { t } = useTranslation();
  const { verifyEmail, resendVerification } = useAuth();
  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (code.length !== CODE_LENGTH) {
      setError(t("verifyEmail.codeInvalid"));
      return;
    }

    setIsLoading(true);
    try {
      await verifyEmail(email, code);
      onVerified();
    } catch (err) {
      setError(getErrorMessage(err, t, "verifyEmail.verifyFailed"));
      setCode("");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setInfo("");
    setIsResending(true);
    try {
      await resendVerification(email);
      setInfo(t("verifyEmail.resent"));
      setCode("");
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(getErrorMessage(err, t, "verifyEmail.resendFailed"));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100 pt-28 pb-12">
      <div className="w-full max-w-md mx-auto bg-white rounded-lg shadow-md">
        <div className="bg-orange text-white rounded-t-lg">
          <h1 className="text-xl text-center font-bold mb-6 py-4">
            {t("verifyEmail.title")}
          </h1>
        </div>
        <form className="p-6" onSubmit={handleSubmit}>
          <p className="mb-2 text-sm text-gray-700">
            {t("verifyEmail.intro")}{" "}
            <span className="font-semibold break-all">{email}</span>
          </p>
          <p className="mb-4 text-xs text-gray-600">
            {t("verifyEmail.spamHint")}
          </p>

          {error && (
            <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
              {error}
            </div>
          )}

          {info && !error && (
            <div className="mb-4 p-3 bg-green-100 border border-green-400 text-green-800 rounded">
              {info}
            </div>
          )}

          <div className="mb-6">
            <label
              className="block text-gray-700 text-sm font-bold mb-2"
              htmlFor="verificationCode"
            >
              {t("verifyEmail.codeLabel")}
            </label>
            <input
              className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 text-center text-2xl tracking-[0.5em] leading-tight focus:outline-none focus:shadow-outline"
              id="verificationCode"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={CODE_LENGTH}
              placeholder="000000"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))
              }
              required
            />
          </div>

          <div className="flex items-center justify-between">
            <Button
              type="submit"
              isLoading={isLoading}
              disabled={isLoading || code.length !== CODE_LENGTH}
              text={
                isLoading ? t("verifyEmail.verifying") : t("verifyEmail.verify")
              }
            />
          </div>

          <div className="mt-4 text-center">
            <button
              type="button"
              className="text-orange hover:text-orangeDark text-sm disabled:text-gray-400 disabled:cursor-not-allowed"
              onClick={handleResend}
              disabled={secondsLeft > 0 || isResending}
            >
              {secondsLeft > 0
                ? t("verifyEmail.resendIn", { seconds: secondsLeft })
                : t("verifyEmail.resend")}
            </button>
          </div>

          <div className="mt-6 text-center">
            <button
              type="button"
              className="text-gray-600 hover:text-gray-800 text-sm"
              onClick={onBack}
            >
              {backLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
