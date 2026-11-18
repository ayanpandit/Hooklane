import type { Metadata } from "next";
import SignupPage from "@/components/login_signup/SignupPage";

export const metadata: Metadata = {
  title: "Create Account · Hooklane",
  description: "Create your Hooklane account.",
};

export default function Page() {
  return <SignupPage />;
}
