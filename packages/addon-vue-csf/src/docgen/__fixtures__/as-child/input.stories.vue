<script setup lang="ts">
import preview from '#.storybook/preview';
import ChildItem from './ChildItem.vue';
import ChildList from './ChildList.vue';

/** A list, in stories that write their markup themselves. */
const { Story } = preview.meta({
  title: 'Fixtures/As child',
  component: ChildList,
  subcomponents: { ChildItem },
});
</script>

<template>
  <!-- The markup of the story, as written. -->
  <Story name="Composed" as-child>
    <ChildList>
      <ChildItem done>Write the stories</ChildItem>
      <ChildItem>Read the docs</ChildItem>
    </ChildList>
  </Story>

  <!-- It does not have to use the component of the meta. -->
  <Story name="Plain markup" as-child>
    <p>No list yet.</p>
  </Story>
</template>
