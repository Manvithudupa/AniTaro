import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Menu, Search } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import SearchDropdown from "@/components/search/SearchDropdown";
import UserDropdown from "@/components/user/UserDropdown";
import { cn } from "@/lib/utils";

const BROWSE_LINKS = [
  { label: "Trending", to: "/category/trending" },
  { label: "Popular", to: "/category/popular" },
  { label: "Top rated", to: "/category/rating" },
  { label: "This season", to: "/category/season" },
  { label: "Upcoming", to: "/category/upcoming" },
  { label: "Schedule", to: "/schedule" },
];

const PRIMARY_LINKS = [
  { label: "Home", to: "/", end: true },
  { label: "Watchlist", to: "/watchlist" },
];

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "inline-flex h-9 items-center rounded px-3 text-sm transition-colors",
    isActive
      ? "bg-secondary text-foreground"
      : "text-muted-foreground hover:text-foreground"
  );

export default function Header() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const isBrowseActive =
    location.pathname.startsWith("/category") || location.pathname === "/schedule";

  useEffect(() => {
    setSearchOpen(false);
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!searchOpen) {
      setSearchQuery("");
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [searchOpen]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;
    setSearchOpen(false);
    setSearchQuery("");
    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background">
      <div className="shell">
        <div className="flex h-16 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4 lg:gap-6">
            <Link
              to="/"
              className="shrink-0 text-lg font-semibold tracking-tight text-foreground"
            >
              AniTaro
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>

              <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-haspopup="menu"
                    className={cn(
                      "inline-flex h-9 items-center gap-1 rounded px-3 text-sm transition-colors",
                      isBrowseActive
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Browse
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  {BROWSE_LINKS.map((link) => (
                    <DropdownMenuItem key={link.to} asChild className="cursor-pointer">
                      <Link to={link.to} onClick={() => setMenuOpen(false)}>
                        {link.label}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <NavLink to="/watchlist" className={navLinkClass}>
                Watchlist
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSearchOpen(true)}
              aria-label="Search anime"
              aria-haspopup="dialog"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </Button>

            <UserDropdown />

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-[85vw] max-w-sm border-l border-border/60 bg-background p-0"
              >
                <SheetHeader className="border-b border-border/60 px-5 py-4 text-left">
                  <SheetTitle className="text-base font-semibold">Menu</SheetTitle>
                  <SheetDescription className="sr-only">Site navigation</SheetDescription>
                </SheetHeader>

                <div className="overflow-y-auto px-3 py-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setSearchOpen(true);
                    }}
                    className="mb-4 flex min-h-11 w-full items-center gap-3 rounded-md border border-border/60 bg-card px-3 text-sm text-muted-foreground"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    Search anime
                  </button>

                  <nav aria-label="Mobile" className="space-y-1">
                    {PRIMARY_LINKS.map((link) => (
                      <NavLink
                        key={link.to}
                        to={link.to}
                        end={link.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            "flex min-h-11 items-center rounded-md px-3 text-sm transition-colors",
                            isActive
                              ? "bg-secondary text-foreground"
                              : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                          )
                        }
                      >
                        {link.label}
                      </NavLink>
                    ))}
                  </nav>

                  <p className="mt-6 px-3 text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Browse
                  </p>
                  <nav aria-label="Browse categories" className="mt-2 space-y-1">
                    {BROWSE_LINKS.map((link) => (
                      <Link
                        key={link.to}
                        to={link.to}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex min-h-11 items-center rounded-md px-3 text-sm transition-colors",
                          location.pathname === link.to
                            ? "bg-secondary text-foreground"
                            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                        )}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </nav>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="top-[12%] max-w-xl translate-y-0 gap-0 border-border/70 bg-popover p-0">
          <DialogTitle className="sr-only">Search anime</DialogTitle>
          <DialogDescription className="sr-only">
            Type a title to see suggestions, then press Enter to see all results.
          </DialogDescription>

          <form
            onSubmit={submitSearch}
            className="flex items-center gap-3 border-b border-border/60 px-4"
            role="search"
          >
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <Input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search anime"
              aria-label="Search anime"
              className="h-14 flex-1 border-0 bg-transparent px-0 pr-10 text-base focus-visible:outline-none md:text-base"
            />
            <kbd className="hidden rounded border border-border/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline">
              Esc
            </kbd>
          </form>

          <div className="max-h-[60vh] overflow-y-auto p-2">
            <SearchDropdown query={searchQuery} onSelect={() => setSearchOpen(false)} />
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
