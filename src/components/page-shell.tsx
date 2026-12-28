export function SiteFooter() {
  return (
    <footer className="no-print mt-16 border-t border-border pt-6 text-[13px] text-muted-foreground">
      With ❤️ from{" "}
      <a
        className="underline underline-offset-2 hover:text-foreground"
        href="https://atharvabhagwat.dev/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Atharva
      </a>{" "}
      and{" "}
      <a
        className="underline underline-offset-2 hover:text-foreground"
        href="https://www.yashraut.com/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Yash
      </a>{" "}
      · Made with{" "}
      <a
        className="underline underline-offset-2 hover:text-foreground"
        href="https://claude.ai/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Claude
      </a>{" "}
      · Favicon by{" "}
      <a
        className="underline underline-offset-2 hover:text-foreground"
        href="https://www.flaticon.com/free-icon/recipe_3565466"
        target="_blank"
        rel="noopener noreferrer"
      >
        Flaticon
      </a>
      .
    </footer>
  );
}