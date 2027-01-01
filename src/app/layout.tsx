import type { Metadata } from "next";
import { AuthProvider } from "@/hooks/UnifiedAuthContext";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/theme/theme-provider";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import "./globals.css";
import "./landing.css";
import "./workspace.css";
import "./help-widget.css";
import { HelpWidget } from "@/components/help/HelpWidget";

export const metadata: Metadata = {
  title: "TaxMate - Professional Tax & Accounting Management Platform",
  description: "Connect with chartered accountants for professional financial services, tax planning, GST, and compliance solutions.",
  icons: { icon: "/taxmate-icon.png", apple: "/taxmate-icon.png" },
  keywords: ["chartered accountant", "tax consultation", "GST filing", "ITR filing", "financial services", "CA marketplace"],
  authors: [{ name: "TaxMate" }],
  creator: "TaxMate",
  publisher: "TaxMate",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased bg-background text-foreground">
        <ErrorBoundary>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
            <AuthProvider>
              <div className="flex flex-col min-h-screen">
                {children}
              </div>
              <HelpWidget />
              <Toaster position="top-right" richColors />
            </AuthProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
