# Job Board CSS and XPath Selector Troubleshooting

## Listing Card Containers
Prefer semantic structural attributes such as `data-testid`, `data-automation`, `role="listitem"`, or stable `article` / `li` containers over hashed utility classes (for example, `css-1a2b3c`) that rotate across frontend builds.

## Application Form Field Mapping
When standard `name` or `autocomplete` attributes are missing on ATS forms (Greenhouse, Lever, Workday), inspect `aria-label`, `placeholder`, and associated `<label for="...">` text. Prefer unique `[data-testid="..."]`, `[name="..."]`, or scoped `input[type="..."][placeholder="..."]` selectors.

## Security Constraint
Valid selectors must never contain `javascript:`, `<script`, `http://`, `https://`, or `data:` schemes.
