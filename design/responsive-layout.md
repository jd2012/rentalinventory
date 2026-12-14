# Responsive layout for Rental Inventory

The rental counter needs the next action in a predictable place, room to compare records and enough space around controls to use them quickly. The web shell uses one gutter for the header, navigation, workspace and footer. Short views reach the viewport bottom. Long views grow with their content, and only wide data tables use an independent horizontal scroll region.

| Pattern | Application |
| --- | --- |
| Full-height shell | Header and navigation size to content. The workspace takes the remaining height. The footer moves with the page when records or forms need more space. |
| Wide-screen workspace | Dashboard detail sections use equal-width columns when each fits. Inventory and search screens use available width without forcing short sections to match the height of long results. |
| Content-driven stacking | Two-panel sections need 30 rem per panel. Inside panels, search rows and paired inventory fields stack when the panel content width is 28 rem or less. Main action rows stack at 550 CSS pixels or less. The New Rental form places its three fields on one line from 54 rem. |
| Native layout | The mobile home grid uses the available height. The tiles stack when the width adjusted for text scaling falls below 360 points or dp. Guest name and due date sit side by side from 620 adjusted points or dp. |
| Accessibility | Preserve DOM and focus order through reflow, keep 44 CSS pixel web controls, and keep long identifiers wrapping. Browser checks include 320 CSS pixels and tab navigation. |

## References and implementation choices

- Skeleton provides a lightweight starting point with a responsive grid and standard HTML controls. Rental Inventory uses that small footprint principle with its own CSS. [Skeleton boilerplate](https://github.com/getskeleton/Skeleton)
- MDN's layout recipes demonstrate a viewport-height shell, flexible panel tracks and component-local breakpoints. These patterns inform the page grid, panel widths and scanner rows. [CSS Layout Cookbook](https://developer.mozilla.org/en-US/docs/Web/CSS/How_to/Layout_cookbook) · [Container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries)
- USWDS uses consistent grid gutters and responsive layout variants. The existing website applies these ideas through shared spacing tokens and keeps its existing component structure. [USWDS layout grid](https://designsystem.digital.gov/components/grid/)
- web.dev recommends picking breakpoints where the content needs them. W3C reflow guidance includes the 320 CSS pixel reference width and an exception for content that needs a two-dimensional layout, such as data tables. [Responsive web design basics](https://web.dev/articles/responsive-web-design-basics) · [WCAG Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow)
