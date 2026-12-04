# Selector Pattern: Avoiding Volatile CSS Hashes

## Resilience Across Deploys
Reject selectors containing `css-[a-z0-9]+` Emotion/Styled-Components hashes or long numeric IDs; prefer semantic tags and `aria-*`/`data-*` attributes.
