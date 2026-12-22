---
'@storybook/addon-vue-csf': patch
---

Log the calls of spies written in `:args`, e.g. `:args="{ onClick: fn() }"`, in the Actions panel, and count them in `play` functions across re-renders. Args that change during a `play` function are sent to Controls once it ends, so the story does not restart its spies midway. Date args can be edited in Controls.
