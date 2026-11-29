interface TeosferIconProps {
  size?: number;
  className?: string;
  isActive?: boolean;
}

/**
 * ANA SAYFA / BUGÜN — İnce çizgili eğitim/üretkenlik ev ikonu
 */
export function TeosferHomeIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.75 10.25L12 3.5L20.25 10.25" />
      <path d="M5.5 8.85V19.25C5.5 20.08 6.17 20.75 7 20.75H17C17.83 20.75 18.5 20.08 18.5 19.25V8.85" />
      <path d="M9.75 20.75V14.75C9.75 14.2 10.2 13.75 10.75 13.75H13.25C13.8 13.75 14.25 14.2 14.25 14.75V20.75" />
    </svg>
  );
}

/**
 * KEŞFET — İnce çizgili pusula ikonu
 */
export function TeosferExploreIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="8.75" />
      <polygon points="15.75 8.25 13.35 13.35 8.25 15.75 10.65 10.65 15.75 8.25" />
    </svg>
  );
}

/**
 * DÜELLO — İnce çizgili çapraz düello ikonu
 */
export function TeosferDuelIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
      <line x1="13" y1="19" x2="19" y2="13" />
      <line x1="16" y1="16" x2="20" y2="20" />
      <line x1="19" y1="21" x2="21" y2="19" />
      <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" />
      <line x1="5" y1="14" x2="9" y2="18" />
      <line x1="7" y1="17" x2="4" y2="20" />
      <line x1="3" y1="19" x2="5" y2="21" />
    </svg>
  );
}

/**
 * PROFİL — İnce çizgili kullanıcı ikonu
 */
export function TeosferProfileIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="7.5" r="3.25" />
      <path d="M5 19.75C5.45 16.25 8.15 14 12 14C15.85 14 18.55 16.25 19 19.75" />
    </svg>
  );
}

/**
 * ÇALIŞMA PLANI / BİLİŞSEL KOÇ — İnce çizgili akademik zihin ikonu
 */
export function TeosferBrainIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 5.25C12 4.01 10.99 3 9.75 3C8.66 3 7.75 3.78 7.54 4.81C6.24 5.02 5.25 6.14 5.25 7.5C5.25 8.03 5.4 8.53 5.66 8.95C4.68 9.53 4 10.6 4 11.83C4 13.3 4.94 14.55 6.26 15.01C6.17 15.32 6.12 15.65 6.12 16C6.12 17.93 7.69 19.5 9.62 19.5C10.58 19.5 11.45 19.11 12 18.48" />
      <path d="M12 5.25C12 4.01 13.01 3 14.25 3C15.34 3 16.25 3.78 16.46 4.81C17.76 5.02 18.75 6.14 18.75 7.5C18.75 8.03 18.6 8.53 18.34 8.95C19.32 9.53 20 10.6 20 11.83C20 13.3 19.06 14.55 17.74 15.01C17.83 15.32 17.88 15.65 17.88 16C17.88 17.93 16.31 19.5 14.38 19.5C13.42 19.5 12.55 19.11 12 18.48" />
      <line x1="12" y1="5.25" x2="12" y2="18.5" />
      <path d="M9.25 9.25C9.25 10.08 9.92 10.75 10.75 10.75H12" />
      <path d="M14.75 13.25C14.75 12.42 14.08 11.75 13.25 11.75H12" />
    </svg>
  );
}

/**
 * GÜNLÜK 10 / HEDEF — İnce çizgili hedef halkaları ikonu
 */
export function TeosferTargetIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="11" cy="13" r="7" />
      <circle cx="11" cy="13" r="3.5" />
      <path d="M19.25 4.75L11.5 12.5" />
      <polyline points="15.75 4.75 19.25 4.75 19.25 8.25" />
    </svg>
  );
}

/**
 * HATA TEKRARLARI / İLERLEME — İnce çizgili yükselen çubuk ikonu
 */
export function TeosferReviewIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="4" y="13" width="3.5" height="7" rx="1" />
      <rect x="10.25" y="9" width="3.5" height="11" rx="1" />
      <rect x="16.5" y="4.75" width="3.5" height="15.25" rx="1" />
    </svg>
  );
}

/**
 * ÇALIŞMA ÖNCELİĞİ / ZAYIF BRANŞ — İnce çizgili odak kalkanı ikonu
 */
export function TeosferShieldIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 3.25L19 5.9V10.85C19 15.3 16.2 18.6 12 20.75C7.8 18.6 5 15.3 5 10.85V5.9L12 3.25Z" />
      <polyline points="9.25 11.75 11.2 13.7 14.85 9.85" />
    </svg>
  );
}

/**
 * HATA DEFTERİ / NOTLAR — İnce çizgili spiralli defter ikonu
 */
export function TeosferNotebookIcon({
  size = 24,
  className = "",
}: TeosferIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="6.25" y="3.5" width="13.25" height="17" rx="2" />
      <line x1="6.25" y1="6.5" x2="4.25" y2="6.5" />
      <line x1="6.25" y1="10.25" x2="4.25" y2="10.25" />
      <line x1="6.25" y1="14" x2="4.25" y2="14" />
      <line x1="6.25" y1="17.5" x2="4.25" y2="17.5" />
      <line x1="10" y1="8.25" x2="15.75" y2="8.25" />
      <line x1="10" y1="12" x2="15" y2="12" />
      <line x1="10" y1="15.75" x2="13.5" y2="15.75" />
    </svg>
  );
}
