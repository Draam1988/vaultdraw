import { courseText } from "../../localization/courseLanguage";
export const Welcome = () => (
  <p className="vault-setup__lead">
    {courseText(
      "A short setup, about a minute. Every answer can be changed later in Settings, and you can skip it at any time.",
    )}
  </p>
);
