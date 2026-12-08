"use client";

import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { appLogger } from "@/shared/lib/appLogger";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    appLogger.warn("User attempted to access non-existent route", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-6">
        <h1 className="text-9xl font-bold text-primary/20">404</h1>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">Oops! Page not found</h2>
          <p className="text-muted-foreground">The page you are looking for doesn't exist or has been moved.</p>
        </div>
        <Button asChild>
          <Link to="/">Return to Home</Link>
        </Button>
      </div>
    </div>
  );
};

export default NotFound;