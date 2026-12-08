"use client";

import React from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

interface AppLayoutProps {
  children: React.ReactNode;
}

const AppLayout = ({ children }: AppLayoutProps) => {
  return (
    <div className="flex h-screen h-dvh w-full min-w-0 overflow-hidden bg-background">
      <a
        href="#projectbrain-main"
        className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground shadow-lg transition-transform focus:translate-y-0"
      >
        Ga naar hoofdinhoud
      </a>
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Header />
        <main id="projectbrain-main" tabIndex={-1} data-projectbrain-main="true" className="w-full min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-28 pt-6 outline-none md:px-8 md:pt-8 lg:px-12 lg:pb-10 lg:pt-10">
          <div className="mx-auto w-full min-w-0 max-w-[1380px] animate-fade-in">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
