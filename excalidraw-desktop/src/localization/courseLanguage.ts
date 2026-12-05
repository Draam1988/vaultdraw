import { interfaceRu } from "./interfaceRu";

export const isRussianCourse =
  import.meta.env.VITE_VAULTDRAW_COURSE_LANG === "ru";

export const courseText = (source: string): string =>
  isRussianCourse && Object.hasOwn(interfaceRu, source)
    ? interfaceRu[source]
    : source;

export function courseCommandTitle(title: string): string {
  const direct = courseText(title);
  if (!isRussianCourse || direct !== title) {
    return direct;
  }
  const separator = title.indexOf(": ");
  if (separator < 0) {
    return title;
  }
  return `${courseText(title.slice(0, separator))}: ${courseText(
    title.slice(separator + 2),
  )}`;
}
