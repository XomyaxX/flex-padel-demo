import type { Metadata } from "next";
import { Fira_Sans, Manrope, Oswald } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { MockBoot } from "@/components/MockBoot";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin", "cyrillic"],
  variable: "--font-manrope",
});
const oswald = Oswald({
  subsets: ["latin", "cyrillic"],
  variable: "--font-oswald",
});
const fira = Fira_Sans({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "700"],
  variable: "--font-fira",
});

export const metadata: Metadata = {
  title: "Flex Padel CRM · демо",
  description: "Статическое демо CRM Flex Padel. Все данные выдуманы.",
};

const THEME_BOOT = `(function(){try{var t=localStorage.getItem("fp-theme");if(t!=="light"&&t!=="dark")t="light";document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className={`${manrope.variable} ${oswald.variable} ${fira.variable} antialiased`}>
        <MockBoot>
          <AppShell>{children}</AppShell>
        </MockBoot>
      </body>
    </html>
  );
}
