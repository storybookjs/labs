---
'@storybook/addon-vue-csf': minor
---

Args can use the state of the stories file. With `:args="{ count, onClick: () => count++ }"`, a change of `count` re-renders the story and updates Controls, and an edit in Controls still applies: the last change wins.
