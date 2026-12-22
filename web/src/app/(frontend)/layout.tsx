import { Fraunces, Noto_Sans_Tamil, Plus_Jakarta_Sans } from "next/font/google"
import React from "react"
import "./styles.css"

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["400", "500", "600", "700"] })
const display = Fraunces({ subsets: ["latin"], variable: "--font-display", weight: ["600", "700"] })
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", weight: ["400", "600", "700"] })

export const metadata = {
  description: "Karuvadu and fish oorugai from Kumari Fish Market.",
  title: "Kumari Fish Market",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${display.variable} ${tamil.variable} h-auto`}>
      <body className="min-h-0 bg-background text-foreground">{children}</body>
    </html>
  )
}
