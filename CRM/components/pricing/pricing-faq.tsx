"use client"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

const faqs = [
  {
    question: "What is SocialSync?",
    answer:
      "SocialSync is a social media management tool in development. The aim is to let creators and small businesses write, schedule and publish posts to several platforms from one place, and keep track of leads.",
  },
  {
    question: "Can I use it to publish posts today?",
    answer:
      "Not yet. Publishing, scheduling and account connections are still being built. The demo shows the design with sample data.",
  },
  {
    question: "How does the pilot work?",
    answer:
      "The pilot is free. Send us a message on the contact page and we'll get in touch about places and timing.",
  },
  {
    question: "Which platforms will you support?",
    answer:
      "We're planning for Instagram, Facebook, TikTok and YouTube. Each platform has to approve our access first, so they may arrive at different times.",
  },
  {
    question: "Are the prices final?",
    answer:
      "No. They show what we expect to charge after the pilot, and both prices and features may change. Nothing is on sale yet.",
  },
  {
    question: "Will I be charged after the pilot?",
    answer:
      "No. We don't take payment details for the pilot, and you would have to choose a paid plan yourself.",
  },
]

export default function PricingFaq() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold">Frequently Asked Questions</h2>
        <p className="mt-2 text-muted-foreground">Got questions? We've got answers.</p>
      </div>

      <Accordion type="single" collapsible className="w-full">
        {faqs.map((faq, index) => (
          <AccordionItem key={index} value={`item-${index}`}>
            <AccordionTrigger className="text-left">{faq.question}</AccordionTrigger>
            <AccordionContent>
              <p className="text-muted-foreground">{faq.answer}</p>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <div className="mt-10 text-center">
        <p className="text-muted-foreground">Still have questions? We're here to help.</p>
        <div className="mt-3">
          <a href="/contact" className="text-blue-500 hover:text-blue-600 font-medium">
            Contact us →
          </a>
        </div>
      </div>
    </div>
  )
}
