import type { Metadata } from "next"
import Banner from "@/components/site/home/banner"
import Features from "@/components/site/home/features"
import About from "@/components/site/home/about"
import Services from "@/components/site/home/services"
import Stories from "@/components/site/home/stories"
import ContactSection from "@/components/site/home/contact-section"

export const metadata: Metadata = {
  title: "SocialSync - One post for every platform",
  description:
    "We're building one place to write, schedule and publish to Instagram, Facebook, TikTok and YouTube. Join the free pilot.",
}

export default function Home() {
  return (
    <>
      <Banner />
      <Features />
      <About />
      <Services />
      <Stories />
      <ContactSection />
    </>
  )
}
