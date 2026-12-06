export type SocialLink = {
  id: string;
  label: string;
  url: string;
  /** Professional channels are returned as contact options; others as "other". */
  professional: boolean;
};

export type Education = {
  institution: string;
  field: string;
  status: string;
};

export type ResumeAsset = {
  title: string;
  /** Site-relative path to a file under /public. */
  path: string;
  format: string;
  mimeType: string;
};

export type Profile = {
  name: string;
  headline: string;
  rotatingTitles: string[];
  tagline: string;
  about: { lead: string; highlight: string; rest: string };
  availability: string;
  education: Education[];
  siteUrl: string;
  socialLinks: SocialLink[];
  /** Only set when an email is intentionally published on the site. */
  email: string | null;
  /** Set to null to stop advertising the résumé. */
  resume: ResumeAsset | null;
};
