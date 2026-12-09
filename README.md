# EMI Calculator

A loan EMI calculator built with React and TypeScript. Enter a loan amount, interest rate and tenure, or drag the sliders, and see the monthly EMI, total interest and total payable update live.



![alt text](image-1.png)
## Features

- Inputs for loan amount, annual interest rate and tenure (in months or years)
- Sliders synced with the text inputs, with results updating as you type or drag
- Input validation with a clear message under each field
- Monthly EMI, total interest and total payable, formatted in Indian rupees (₹1,00,000 style)
- Principal vs interest breakdown bar
- Responsive layout, tested down to 320px width
- Accessible: labelled inputs, keyboard support, visible focus states, live result announcements

## Tech stack

- React + TypeScript
- Vite
- Plain CSS with CSS variables (no UI library)

## Getting started

```bash
git clone [your-repo-link]
cd emi-calculator
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

## How the EMI is calculated

EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)

- **P** = loan amount
- **r** = monthly interest rate (annual rate ÷ 12 ÷ 100)
- **n** = tenure in months

Total interest = (EMI × n) − P

## Validation and edge cases

| Field | Rule |
|---|---|
| Loan amount | Must be a number between ₹1,000 and ₹10 crore |
| Interest rate | 0% to 30%, up to two decimal places |
| Tenure | Whole number, 1 to 360 months (or up to 30 years) |

- **0% interest:** the formula divides by zero at r = 0, so this case is handled separately: EMI = P ÷ n.
- Empty or non-numeric input shows an error and hides the result, so it never shows a wrong figure.

## Design decisions

- **Colours:** blue for controls and green for results, so the user's eye goes straight to the numbers that matter.
- **Live updates instead of a Calculate button:** with sliders, instant feedback felt more natural than an extra click.
- **Indian number formatting:** amounts use `Intl.NumberFormat('en-IN')`, since lakhs and crores are what users here read naturally.