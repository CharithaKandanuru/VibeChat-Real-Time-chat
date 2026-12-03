export default function BrandLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Confab Logo"
    >
      <defs>
        <linearGradient id="confabGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#C2410C" />
        </linearGradient>
      </defs>
      <path
        d="M20 4C11.163 4 4 10.716 4 19C4 22.34 5.174 25.424 7.16 27.916L5.3 34.6C5.1 35.32 5.78 35.96 6.48 35.72L13.48 33.36C15.5 33.78 17.7 34 20 34C28.837 34 36 27.284 36 19C36 10.716 28.837 4 20 4Z"
        fill="url(#confabGrad)"
      />
      <rect x="12" y="16" width="3" height="6" rx="1.5" fill="white" />
      <rect x="18.5" y="12" width="3" height="14" rx="1.5" fill="white" />
      <rect x="25" y="15" width="3" height="8" rx="1.5" fill="white" />
    </svg>
  );
}
