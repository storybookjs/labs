<script lang="ts">
type Size = 'small' | 'large';

const TEXT = 'Text';
const SIZE: Size = 'small';

let count = 1;
count = 2;
var total = 0;

function sizeOf(): Size {
  return SIZE;
}
enum Kind {
  Main,
}
namespace Names {
  export const main = 'main';
}
declare const Declared: string;

console.log(total, sizeOf(), Kind.Main, Names.main);

export default { inheritAttrs: false };
</script>

<script setup lang="ts">
import preview from '#.storybook/preview';
import StatementLabel from './StatementLabel.vue';

/** The CSF text only has the constants of the plain script. */
const { Story } = preview.meta({
  title: 'Fixtures/Plain script statements',
  component: StatementLabel,
});
</script>

<template>
  <!-- A constant is known to the snippet; a variable, which can change, is not. -->
  <Story name="Constant" :args="{ text: TEXT }" />
  <Story name="Variable" :args="{ count }" />

  <!-- Has the name of a constant that is only declared. -->
  <Story name="Declared" />
</template>
