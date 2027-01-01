/** `git` runs Git and gives back what it says. `main` is where releases come from, such as "origin/main". */
export function newestRelease(git: (...options: string[]) => string, main: string): string | undefined;
