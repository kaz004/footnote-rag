// Sample documents for an invented student residence, written for this project.
export const SAMPLES = [
  { id: 's-handbook', name: 'Residence handbook.md', text: `# Residence handbook
Northgate House is a student residence with 214 rooms over six floors. This handbook applies to every resident from the day they collect a key until the day they return it.

## Moving in
Rooms are ready from 2 pm on the first day of your contract. Bring a photo ID and your confirmation email to the front desk, which is staffed from 7 am to 11 pm. If you arrive after 11 pm, the night guard can let you in, but you will collect your key the next morning.
You have 72 hours to fill in the room condition form. Damage that is not on the form may be charged to you when you leave.

## Guests
Each resident may host up to two guests at a time. Guests must sign in at the front desk and leave a photo ID until they go. Overnight guests are allowed for a maximum of three nights in any calendar month. Guests may not stay overnight in the two weeks before final exams.

## Quiet hours
Quiet hours run from 10:30 pm to 7 am from Sunday to Thursday, and from midnight to 8 am on Friday and Saturday. During exam weeks, quiet hours apply all day except from 5 pm to 7 pm. A first noise complaint leads to a written warning. A third complaint in one term is referred to the residence committee.

## Kitchens and laundry
Every floor has one shared kitchen. Label your food with your name and the date; unlabelled food is removed every Monday morning. Electric kettles are allowed in rooms, but hot plates, toasters and rice cookers are not.
The laundry room is in the basement and is open from 6 am to midnight. A wash costs 60 rupees and a dryer cycle costs 40 rupees, paid with your residence card.

## Leaving
Give at least 30 days' written notice before you move out. Notice must be sent by email to the front desk and counts from the day it is received. Clear your room by 11 am on your last day. Return your key and residence card in person; a missing key costs 850 rupees.
` },
  { id: 's-fees', name: 'Fees and refunds.md', text: `# Fees and refunds
This policy covers rent, the security deposit and other charges at Northgate House for the 2026 to 2027 academic year. All amounts are in Indian rupees.

## Rent
| Room | Monthly rent | Security deposit |
| --- | --- | --- |
| Single room | 14,500 | 20,000 |
| Twin room, per person | 9,800 | 15,000 |
| Studio | 21,000 | 30,000 |

Rent is due on the 5th of each month. You can pay by UPI, bank transfer or card. Card payments carry a 1.8 percent processing charge, which the residence does not keep.

## Late payment
There is a grace period of five days. After that, a late fee of 150 rupees is added for each day, up to a maximum of 3,000 rupees a month. If you expect to pay late, email accounts before the due date to ask for a payment plan. A payment plan splits one month's rent into three parts and stops the late fee.

## Security deposit
The deposit is returned within 21 days of the day you hand back your key. It is paid to the bank account that you named when you booked. We subtract unpaid rent, damage that is not on your room condition form, and a cleaning charge of 1,200 rupees if the room is not left clean.
If you leave without giving 30 days' notice, half of the deposit is kept.

## Refunds
If you cancel more than 14 days before your contract starts, you get a full refund of everything you have paid. If you cancel later than that, the first month's rent is kept. Rent for a month that has already started is not refunded, except for a medical reason supported by a doctor's letter.
` },
  { id: 's-safety', name: 'Safety and repairs.md', text: `# Safety and repairs
This guide explains how to report a problem at Northgate House and what to do in an emergency.

## Reporting a repair
Report repairs in the residents' app under Repairs, with a photo if you can. Urgent problems are fixed within 4 hours: a water leak, no electricity, a broken door lock or a lift with someone inside. Everything else is fixed within 5 working days. If a repair takes longer than that, you get 200 rupees off your rent for each extra day.
A technician may enter your room between 10 am and 5 pm. You will be told at least 24 hours before, unless the problem is urgent.

## Fire
If you hear the alarm, leave by the nearest stairs and do not use the lift. The assembly point is the basketball court behind the building. Fire drills are held twice a term. Covering a smoke detector leads to a fine of 5,000 rupees, and a second time ends your contract.

## Keys and locks
If you are locked out, the front desk can open your door from 7 am to 11 pm at no cost. Outside those hours, the night guard charges 100 rupees. Report a lost residence card straight away so that it can be blocked. A replacement card costs 250 rupees.

## Internet
Wi-Fi is included in the rent. Each resident can connect up to five devices, and the speed is limited to 100 Mbps per person. Setting up your own router is not allowed because it interferes with the network. For help, write to the network desk, which answers from 9 am to 6 pm on working days.

## Health
A nurse is at the residence on Tuesday and Friday from 4 pm to 7 pm, in room G04. First aid boxes are in every kitchen and at the front desk. In a medical emergency, call 112 first and then the front desk.
` },
];

// Questions with known answers. `expect` must appear in a sentence that the search returns.
// Questions with expect: null have no answer in the documents.
export const CHECKS = [
  { q: 'What happens to my deposit if I leave early?', doc: 's-fees', expect: 'half of the deposit is kept' },
  { q: 'How many nights can a friend sleep over?', doc: 's-handbook', expect: 'maximum of three nights' },
  { q: 'Can I cook with a rice cooker in my room?', doc: 's-handbook', expect: 'rice cookers are not' },
  { q: 'What is the penalty for paying rent late?', doc: 's-fees', expect: '150 rupees' },
  { q: 'I lost my key, what will it cost?', doc: 's-handbook', expect: '850 rupees' },
  { q: 'How fast is the wifi?', doc: 's-safety', expect: '100 Mbps' },
  { q: 'Where do we gather when the fire alarm rings?', doc: 's-safety', expect: 'basketball court' },
  { q: 'How long until a leaking pipe is fixed?', doc: 's-safety', expect: 'within 4 hours' },
  { q: 'When must noise stop on weekends?', doc: 's-handbook', expect: 'midnight to 8 am' },
  { q: 'How much is a studio per month?', doc: 's-fees', expect: '21,000' },
  { q: 'When can I see a nurse?', doc: 's-safety', expect: 'Tuesday and Friday' },
  { q: 'Do I get my money back if I cancel before moving in?', doc: 's-fees', expect: 'full refund' },
  { q: 'How do I pay by instalments?', doc: 's-fees', expect: 'payment plan' },
  { q: 'What time does the laundry close?', doc: 's-handbook', expect: '6 am to midnight' },
  { q: 'How much notice do I have to give?', doc: 's-handbook', expect: '30 days' },
  { q: 'Can I bring a toaster?', doc: 's-handbook', expect: 'toasters' },
  { q: 'How long do repairs take?', doc: 's-safety', expect: '5 working days' },
  { q: 'How many devices can I connect?', doc: 's-safety', expect: 'five devices' },
  { q: 'What does it cost to wash clothes?', doc: 's-handbook', expect: '60 rupees' },
  { q: 'When do I need to be out of my room on the last day?', doc: 's-handbook', expect: '11 am' },
  { q: 'How soon do I get my deposit back?', doc: 's-fees', expect: 'within 21 days' },
  { q: 'Is there an extra charge for paying by card?', doc: 's-fees', expect: '1.8 percent' },
  { q: 'What happens if I cover the smoke detector?', doc: 's-safety', expect: '5,000 rupees' },
  { q: 'I am locked out at 2 am, what do I pay?', doc: 's-safety', expect: 'charges 100 rupees' },
  { q: 'What day is rent due?', doc: 's-fees', expect: '5th of each month' },
  { q: 'What is the deposit for a twin room?', doc: 's-fees', expect: '15,000' },
  { q: 'Can a technician come in without telling me?', doc: 's-safety', expect: '24 hours before' },
  { q: 'Who do I call if someone is seriously ill?', doc: 's-safety', expect: 'call 112' },
  { q: 'When is old food thrown away?', doc: 's-handbook', expect: 'every Monday' },
  { q: 'What happens after three noise complaints?', doc: 's-handbook', expect: 'residence committee' },
  { q: 'Can I install my own router?', doc: 's-safety', expect: 'router is not allowed' },
  { q: 'When does the front desk open?', doc: 's-handbook', expect: '7 am to 11 pm' },
  { q: 'Is there a swimming pool?', expect: null },
  { q: 'Can I keep a cat?', expect: null },
  { q: 'Who won the cricket world cup?', expect: null },
  { q: 'What is the parking fee for a car?', expect: null },
  { q: 'Is there a gym?', expect: null },
  { q: 'Can I smoke in my room?', expect: null },
  { q: 'Do you have bicycles for rent?', expect: null },
  { q: 'Is breakfast included?', expect: null },
  { q: 'What is the CEO called?', expect: null },
  { q: 'How do I apply for a scholarship?', expect: null },
  { q: 'Which bus goes to the airport?', expect: null },
  { q: 'Can I paint the walls?', expect: null },
];
