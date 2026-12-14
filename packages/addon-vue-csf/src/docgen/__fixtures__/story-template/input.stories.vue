<script setup lang="ts">
import preview from '#.storybook/preview';
import TemplateField from './TemplateField.vue';

/** A text field, in stories that write their own template. */
const { Story } = preview.meta({
  title: 'Fixtures/Story template',
  component: TemplateField,
  args: { label: 'Name' },
});
</script>

<template>
  <!-- The template gets the args. -->
  <Story name="In a form" :args="{ error: 'Required' }">
    <template #template="{ args }">
      <form class="stack">
        <TemplateField v-bind="args" />
        <button type="submit">Save</button>
      </form>
    </template>
  </Story>

  <!-- Args can be read one by one. -->
  <Story name="Two fields" :args="{ error: 'Taken' }">
    <template #template="{ args }">
      <fieldset>
        <TemplateField :label="args.label" />
        <TemplateField label="Email" :error="args.error" />
      </fieldset>
    </template>
  </Story>
</template>
