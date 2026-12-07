import { Inter, Noto_Sans_Tamil } from "next/font/google"
import React from "react"
import "./styles.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", weight: ["400", "600"] })

export const metadata = {
  description: "Karuvadu and fish oorugai from Kumari Fish Market.",
  title: "Kumari Fish Market",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${tamil.variable} h-auto`}>
      <body className="min-h-0 bg-background text-foreground">{children}</body>
    </html>
  )
}
