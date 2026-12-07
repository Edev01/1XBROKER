/** Admin billing actions: button label, confirmation wording and the message shown afterwards. */
export const BILLING_ACTIONS = {
  complimentary: {
    label: 'Give free access',
    title: (name) => `Give ${name} free access?`,
    description: 'Their account is marked as complimentary, so they are not asked to pay.',
    done: 'Free access given',
  },
  mark_paid: {
    label: 'Mark as paid',
    title: (name) => `Mark ${name} as paid?`,
    description: 'Use this only after you have received the payment. It does not charge anyone.',
    done: 'Marked as paid',
  },
  unpaid: {
    label: 'Mark as unpaid',
    title: (name) => `Mark ${name} as unpaid?`,
    description: 'They will be asked to pay and may lose access to search, WhatsApp and messages.',
    danger: true,
    done: 'Marked as unpaid',
  },
  cancel: {
    label: 'Cancel subscription',
    title: (name) => `Cancel ${name}'s subscription?`,
    description: 'They may lose access to search, WhatsApp and messages.',
    danger: true,
    done: 'Subscription cancelled',
  },
  refund: {
    label: 'Refund',
    title: (name) => `Refund ${name}?`,
    description: 'This applies the refund action to their subscription and they may lose access. Check the payment in Safepay first.',
    danger: true,
    done: 'Refund action applied',
  },
}
