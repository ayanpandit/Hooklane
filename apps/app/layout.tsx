import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hooklane · Build once. Test anywhere. Deploy on Meta.",
  description:
    "A Meta-compatible WhatsApp API, sandbox and webhooks. Start building your chatbot without the Meta setup.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#F5F2EB] text-[#111111] antialiased">
        {children}
      </body>
    </html>
  );
}
