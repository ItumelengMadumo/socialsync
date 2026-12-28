import Link from "next/link"
import { Button, type ButtonProps } from "@/components/ui/button"

type PilotButtonProps = Pick<ButtonProps, "size" | "className"> & { onClick?: () => void }

/** Main call to action while SocialSync is in development. Goes to the contact form. */
export default function PilotButton({ size, className, onClick }: PilotButtonProps) {
  return (
    <Button size={size} className={className} asChild>
      <Link href="/contact" onClick={onClick}>
        Join the pilot
      </Link>
    </Button>
  )
}
