import Script from "next/script";
import NavBar from "./components/NavBar";
import "./globals.css";

export const metadata = {
  title: "ClubHub",
  description:
    "One place for your club sports team: chat, announcements, events and dues.",
};

// Runs before the page paints so the saved (or system) theme is applied
// without a flash of the wrong colors.
const themeScript = `
(function () {
  try {
    var saved = localStorage.getItem("theme");
    var dark = saved ? saved === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (dark) document.documentElement.setAttribute("data-theme", "dark");
  } catch (e) {}
})();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <NavBar />
        <div className="page">{children}</div>
        <footer className="footer">Made for MIS325</footer>
      </body>
    </html>
  );
}
