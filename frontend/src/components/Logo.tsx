export default function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="36" height="36" rx="10" fill="#6366f1" />
      <path d="M18 8L26 26H10L18 8Z" fill="white" fillOpacity="0.15" />
      <path d="M18 10L24.5 25H11.5L18 10Z" stroke="white" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
      <line x1="13.5" y1="20" x2="22.5" y2="20" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="27" cy="27" r="3" fill="#a5b4fc" />
    </svg>
  )
}
