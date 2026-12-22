import Image from "next/image";
import { NavList } from "./nav-list";

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-52 shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar pb-4 md:flex">
      <div className="flex h-14 shrink-0 items-center px-4">
        <Image
          src="/logo.jpg"
          alt="월드프렙학원"
          width={128}
          height={45}
          preload
        />
      </div>
      <NavList />
    </aside>
  );
}
