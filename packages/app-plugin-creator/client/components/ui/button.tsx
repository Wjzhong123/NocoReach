import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cn } from 'cn';
import { buttonVariants, type VariantProps } from './button-variants.js';

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot='button'
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button };
