import { useSyncExternalStore } from "react";
import { CardPage } from "./pages/CardPage";
import { Home } from "./pages/Home";
import { JoinPage } from "./pages/JoinPage";
import { TablePage } from "./pages/TablePage";

const subscribe = (listener: () => void) => {
  window.addEventListener("popstate", listener);
  window.addEventListener("hashchange", listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener("hashchange", listener);
  };
};

export default function App() {
  const url = useSyncExternalStore(subscribe, () => window.location.pathname + window.location.hash);
  const [page, key = ""] = url.split("#");
  const [first, second] = key.split(".");
  if (page === "/table" && first) return <TablePage key={first} hostKey={first} guestKey={second} />;
  if (page === "/join" && first) return <JoinPage inviteKey={first} />;
  if (page === "/card" && first) return <CardPage guestKey={first} />;
  return <Home />;
}
