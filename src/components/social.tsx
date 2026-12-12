import type { IconType } from "react-icons";
import { FaGithub, FaLinkedin, FaInstagram, FaLink } from "react-icons/fa";
import { profile } from "@/lib/portfolio/content";

const icons: Record<string, IconType> = {
  github: FaGithub,
  linkedin: FaLinkedin,
  instagram: FaInstagram,
};

const links = profile.socialLinks.map((link) => ({
  href: link.url,
  label: link.label,
  Icon: icons[link.id] ?? FaLink,
}));

export default function SocialMediaIcons() {
  return (
    <ul className="flex list-none gap-4 p-0">
      {links.map(({ href, label, Icon }) => (
        <li key={label}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className="text-muted-foreground transition-colors duration-200 hover:text-brand"
          >
            <Icon size={22} />
          </a>
        </li>
      ))}
    </ul>
  );
}
