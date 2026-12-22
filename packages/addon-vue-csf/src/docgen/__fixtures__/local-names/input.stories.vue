<script setup lang="ts">
import preview from '#.storybook/preview';
import NamedButton from './NamedButton.vue';

/** `Story` and `Template` under other names, and tags in kebab-case. */
const { Story: ButtonStory, Template: T } = preview.meta({
  title: 'Fixtures/Local names',
  component: NamedButton,
});
</script>

<template>
  <T v-slot="{ args }"><named-button v-bind="args" /></T>

  <!-- Rendered by the template of the file. -->
  <ButtonStory name="Renamed" :args="{ label: 'Button' }" />

  <!-- A story without a name is named after its export. -->
  <button-story export-name="KebabCase" as-child>
    <p>Use one <named-button label="primary" /> per view.</p>
  </button-story>
</template>
