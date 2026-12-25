import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/shared/components/ProjectSign";
import { appLogger } from "@/shared/lib/appLogger";

const NotFound = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    appLogger.warn("User attempted to access non-existent route", pathname);
  }, [pathname]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-5">
        <BrandMark size={48} />
        <div className="space-y-2">
          <h1 className="pb-page-title">Deze halte bestaat niet</h1>
          <p className="text-muted-foreground">De pagina is verplaatst of het adres klopt niet. Ga naar het begin en kies daar je project.</p>
        </div>
        <Button asChild><Link to="/">Naar het begin</Link></Button>
      </div>
    </main>
  );
};

export default NotFound;
