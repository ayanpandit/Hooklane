import type { Metadata } from "next";
import LoginPage from "@/components/login_signup/LoginPage";

export const metadata: Metadata = {
  title: "Sign In · Hooklane",
  description: "Sign in to your Hooklane account.",
};

export default function Page() {
  return <LoginPage />;
}
