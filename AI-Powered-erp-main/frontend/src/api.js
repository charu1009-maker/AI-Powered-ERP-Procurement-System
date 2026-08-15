function resolveApiBase() {
  const envBase =
    typeof import.meta !== "undefined" ? import.meta.env?.VITE_API_BASE_URL : "";

  if (envBase) {
    return envBase;
  }

  if (typeof window !== "undefined") {
    const { hostname, port, protocol } = window.location;
    const isLocalHost = ["localhost", "127.0.0.1"].includes(hostname);

    if (isLocalHost && port !== "8000") {
      return `${protocol}//127.0.0.1:8000/api`;
    }
  }

  return "/api";
}

const API_BASE = resolveApiBase();

export async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await response.text();
  const contentType = response.headers.get("content-type") || "";
  let data = {};

  if (text) {
    if (contentType.includes("application/json")) {
      data = JSON.parse(text);
    } else {
      const compact = text.replace(/\s+/g, " ").trim();
      const hint = compact.startsWith("<!doctype") || compact.startsWith("<html")
        ? "The frontend received HTML instead of API JSON. Check that the backend is running and the API URL is correct."
        : compact.slice(0, 160);
      throw new Error(hint);
    }
  }

  if (!response.ok) {
    throw new Error(data.detail || "Request failed");
  }

  return data;
}
