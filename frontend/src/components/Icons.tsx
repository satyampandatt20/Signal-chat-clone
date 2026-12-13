export function Icon({
  children,
  className = "h-5 w-5",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

export const IMenu = () => (
  <Icon>
    <line x1="4" y1="6" x2="20" y2="6" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="18" x2="20" y2="18" />
  </Icon>
);
export const ISearch = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3-3" />
  </Icon>
);
export const IFilterLines = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <line x1="4" y1="6" x2="20" y2="6" />
    <line x1="7" y1="12" x2="17" y2="12" />
    <line x1="10" y1="18" x2="14" y2="18" />
  </Icon>
);
export const ICompose = () => (
  <Icon>
    <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.375 2.625a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.375-9.375Z" />
  </Icon>
);
export const IMore = () => (
  <Icon>
    <circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none" />
  </Icon>
);
export const IMoreVert = () => (
  <Icon>
    <circle cx="12" cy="5" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.3" fill="currentColor" stroke="none" />
  </Icon>
);
export const IPhone = ({ className = "h-5 w-5" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M22 16.9v2a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 3.2 2 2 0 0 1 4.1 1h2a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L7.1 8.6a16 16 0 0 0 6 6l1.2-1.1a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6A2 2 0 0 1 22 16.9Z" />
  </Icon>
);
export const IVideo = ({ className = "h-5 w-5" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M15 10l6-3v10l-6-3" />
    <rect x="2" y="7" width="13" height="10" rx="2" />
  </Icon>
);
export const IMic = ({ className = "h-5 w-5" }: { className?: string }) => (
  <Icon className={className}>
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0" />
    <line x1="12" y1="19" x2="12" y2="22" />
  </Icon>
);
export const ISend = () => (
  <Icon className="h-4 w-4">
    <path d="M22 2 11 13" />
    <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
  </Icon>
);
export const IPlus = () => (
  <Icon>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const ISettings = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </Icon>
);
export const IBack = () => (
  <Icon>
    <path d="M15 18l-6-6 6-6" />
  </Icon>
);
export const ILock = ({ className = "h-3.5 w-3.5" }: { className?: string }) => (
  <Icon className={className}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icon>
);
export const ICheck = ({
  double = false,
  color = "currentColor",
  className = "h-3.5 w-5",
}: {
  double?: boolean;
  color?: string;
  className?: string;
}) => (
  <svg viewBox="0 0 24 16" className={className} fill="none" stroke={color} strokeWidth="2">
    <path d="M2 8.5 6.5 13 14 3.5" />
    {double ? <path d="M8 8.5 12.5 13 22 3" /> : null}
  </svg>
);
export const ICircledCheck = ({
  status = "sent",
  className = "h-3.5 w-5",
}: {
  status?: "sending" | "sent" | "delivered" | "read" | string;
  className?: string;
}) => {
  if (status === "sending") {
    return (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="8" cy="8" r="6" opacity="0.7" />
        <path d="M8 5v3l2 1.5" />
      </svg>
    );
  }
  const double = status === "delivered" || status === "read";
  const filled = status === "read";
  return (
    <svg viewBox={double ? "0 0 24 16" : "0 0 16 16"} className={className} fill="none">
      {double ? (
        <>
          <circle
            cx="7"
            cy="8"
            r="5.5"
            fill={filled ? "rgba(255,255,255,0.9)" : "none"}
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <path
            d="M4.6 8.2 6.2 9.8 9.6 6.2"
            stroke={filled ? "#2c6bed" : "currentColor"}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="15"
            cy="8"
            r="5.5"
            fill={filled ? "rgba(255,255,255,0.95)" : "none"}
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <path
            d="M12.6 8.2 14.2 9.8 17.6 6.2"
            stroke={filled ? "#2c6bed" : "currentColor"}
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M5.6 8.2 7.2 9.8 10.6 6.2"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
};
export const IClock = ({ className = "h-3.5 w-3.5" }: { className?: string }) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);
export const IEmoji = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 14s1.5 2 4 2 4-2 4-2" />
    <circle cx="9" cy="10" r="0.8" fill="currentColor" />
    <circle cx="15" cy="10" r="0.8" fill="currentColor" />
  </Icon>
);
export const IHeartPlus = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M19.5 12.6A5.4 5.4 0 0 0 12 5.4a5.4 5.4 0 0 0-7.5 7.2l7.5 7.4 2.5-2.5" />
    <path d="M18 16v5M15.5 18.5h5" />
  </Icon>
);
export const IClose = () => (
  <Icon>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const IGroup = () => (
  <Icon>
    <path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
    <circle cx="10" cy="7" r="3.2" />
    <path d="M21 21v-2a3.5 3.5 0 0 0-2.5-3.3" />
    <path d="M16 4.1a3.2 3.2 0 0 1 0 5.8" />
  </Icon>
);
export const IStories = () => (
  <Icon>
    <rect x="6" y="4" width="12" height="16" rx="2.5" />
    <path d="M3.5 7v10M20.5 7v10" />
  </Icon>
);
export const IChat = ({ filled = false }: { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
  >
    <path d="M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.5-5.2A8.5 8.5 0 1 1 21 12z" />
  </svg>
);
export const IContacts = () => (
  <Icon>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </Icon>
);
export const IArchive = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
    <path d="M10 12h4" />
  </Icon>
);
export const IInfo = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </Icon>
);
export const ITrash = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M3 6h18" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </Icon>
);
export const IEdit = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </Icon>
);
export const ICopy = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Icon>
);
export const IReply = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <polyline points="9 17 4 12 9 7" />
    <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
  </Icon>
);
export const IDownload = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </Icon>
);
export const IFile = ({ className = "h-5 w-5" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
  </Icon>
);
export const IPin = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
  </Icon>
);
export const IBellOff = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    <path d="M18.63 13A17.89 17.89 0 0 1 18 8" />
    <path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14" />
    <path d="M18 8a6 6 0 0 0-9.33-5" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </Icon>
);
export const IBell = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </Icon>
);
export const ILaptop = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <line x1="2" y1="20" x2="22" y2="20" />
  </Icon>
);
export const ISun = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
  </Icon>
);
export const IMoon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </Icon>
);
export const IShield = ({ className = "h-5 w-5" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </Icon>
);
export const ILogout = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </Icon>
);
export const ISignalLogo = ({ className = "h-9 w-9" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5c0 5.25-4.25 9.5-9.5 9.5-1.66 0-3.22-.43-4.58-1.18L3.4 21.4l1.12-3.9A9.46 9.46 0 0 1 2.5 12 9.5 9.5 0 0 1 12 2.5Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeDasharray="2.3 1.7"
      strokeLinecap="round"
    />
    <path
      d="M12 5.2a6.8 6.8 0 0 1 6.8 6.8 6.8 6.8 0 0 1-6.8 6.8c-1.22 0-2.36-.32-3.35-.88l-2.6.7.72-2.53A6.77 6.77 0 0 1 5.2 12 6.8 6.8 0 0 1 12 5.2Z"
      fill="currentColor"
    />
  </svg>
);

export const IUser = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" />
  </Icon>
);

export const IHeart = ({ className = "h-4 w-4" }: { className?: string }) => (
  <Icon className={className}>
    <path d="M12 20.5s-7-4.5-9-9.2C1.7 8 3.6 5 6.8 5c1.9 0 3.4 1 4.2 2.4C11.8 6 13.3 5 15.2 5c3.2 0 5.1 3 3.8 6.3-2 4.7-9 9.2-9 9.2Z" />
  </Icon>
);

export const IVerifiedBadge = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="#2C6BED">
    <path d="M12 2l2.4 2.1 3.1-.3 1.1 3 2.7 1.6-.6 3.1 1.6 2.7-2.2 2.2.3 3.1-3.1.8-1.8 2.5-2.9-1-2.9 1-1.8-2.5-3.1-.8.3-3.1-2.2-2.2 1.6-2.7-.6-3.1 2.7-1.6 1.1-3 3.1.3L12 2zm-1.2 13.2l5.2-5.2-1.2-1.2-4 4-1.8-1.8-1.2 1.2 3 3z" />
  </svg>
);
