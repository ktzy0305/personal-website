export type Project = {
  /** Stable, URL-safe identifier. Do not change once published. */
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  url: string;
  tags: string[];
};
