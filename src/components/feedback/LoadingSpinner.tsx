import { BookOpen } from 'lucide-react'

type LoadingSpinnerProps = { size?: 'small' | 'medium' | 'large'; className?: string }

export default function LoadingSpinner({ size = 'small', className = '' }: LoadingSpinnerProps) {
  return <span className={`loading-spinner loading-spinner-${size} ${className}`} aria-hidden="true">
    <span className="loading-spinner-orbit"><i /></span>
    <BookOpen className="loading-spinner-book" />
    <span className="loading-spinner-sparkle">✦</span>
  </span>
}
