import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Projeto PIX",
  description: "Transferências e gestão de contas com PIX",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className="dark h-full antialiased"
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
