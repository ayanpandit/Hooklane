import type { Metadata } from "next";
import ForgotPasswordPage from "@/components/login_signup/ForgotPasswordPage";

export const metadata: Metadata = {
  title: "Reset Password · Hooklane",
  description: "Reset your Hooklane password.",
};

export default function Page() {
  return <ForgotPasswordPage />;
}
