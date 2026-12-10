import { forwardRef, type InputHTMLAttributes } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CODE_LENGTH, normaliseCode } from "@/lib/adminSecurity";

interface CodeInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type"> {
  value: string;
  onChange: (value: string) => void;
}

/** Six-digit one-time code field: numeric keypad on phones, one-time-code autofill, digits only. */
export const CodeInput = forwardRef<HTMLInputElement, CodeInputProps>(function CodeInput(
  { value, onChange, className, ...rest },
  ref,
) {
  return (
    <Input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={CODE_LENGTH + 2}
      value={value}
      onChange={(e) => onChange(normaliseCode(e.target.value))}
      className={cn("text-center text-lg tracking-[0.4em] font-mono", className)}
      {...rest}
    />
  );
});
