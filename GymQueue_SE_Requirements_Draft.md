# GymQueue SE --- Project Requirements & Discovery Notes

**Document status:** Requirements discovery draft\
**Project:** GymQueue SE\
**Team size:** 6 members\
**Primary audience:** University students and gym staff\
**Language:** Thai and English initially; additional languages may be
considered\
**Last updated:** 25 December 2026

> This document consolidates the information provided by the project
> team during initial discovery. It distinguishes confirmed requirements
> from policies or implementation details that still need validation. It
> is not yet a final Software Requirements Specification (SRS).

------------------------------------------------------------------------

## 1. Project Overview

GymQueue SE is intended to replace or improve the gym's current
queue-management process through an online, responsive web application.

The system should make queue access more orderly and transparent, reduce
the need for students to wait physically just to learn whether a queue
is available, reduce queue-jumping and manual administration, and
provide staff with tools to manage bookings and user eligibility.

The production system is intended to operate under a university domain
ending in `kmutnb.ac.th`. The prototype may use a domain controlled by
the project team.

## 2. Problem Statement

The current process has several problems:

1.  Students may need to arrive around 10 minutes before a session and
    wait at the gym to obtain a queue ticket.
2.  During busy periods (described as a Prime Time period of
    approximately 40 minutes), students may have to wait further, and
    queue-jumping may occur.
3.  Queue order is managed informally by users waiting in person, while
    staff distribute physical queue tickets after students have queued.
4.  A student must exchange their university student ID card to receive
    a physical queue ticket.
5.  The current Google Spreadsheet process is manual. Staff must update
    it to tell students whether a queue/session is available.
6.  Students and staff can access the spreadsheet, but the main audience
    for queue information is students.
7.  There is no online backup-queue mechanism in the current process.
8.  Students cannot conveniently check queue availability and status
    remotely.
9.  Returning a ticket after finishing early may not result in the next
    waiting person in the current round receiving the opportunity; the
    opportunity may instead be passed to the next round.
10. There is no sufficiently reliable real-time view of queue
    availability.

## 3. Project Goals

### 3.1 Primary goals

-   Move queue information and booking workflows online.
-   Make queue ordering more systematic and fair.
-   Allow students to check queue availability without having to wait
    physically at the gym.
-   Reduce manual updates to Google Spreadsheet.
-   Provide real-time queue status updates.
-   Provide staff/admin tools to manage queues, bookings,
    equipment-condition information, and user eligibility.

### 3.2 Long-term goals

-   Deliver a system that can be used in a real university gym
    environment.
-   Keep the system maintainable and extensible.
-   Support future feature development and operational growth.
-   Build a complete queue-management workflow rather than a simple
    queue-status display.

## 4. Users and Roles

The following roles have been identified. The exact permission matrix
still needs to be finalized.

  -----------------------------------------------------------------------
  Role                                Current understanding
  ----------------------------------- -----------------------------------
  Student                             Main user; signs in with a
                                      university Google account, views
                                      their own booking/queue
                                      information, and uses online
                                      booking if eligible.

  University personnel                May be eligible to use the system;
                                      exact eligibility is not yet
                                      confirmed.

  Gym staff                           Distributes physical tickets,
                                      checks student identity, and may
                                      carry out on-site queue operations.
                                      The precise system role is still to
                                      be confirmed.

  Admin                               Can manage queue information and
                                      bookings, configure relevant policy
                                      values, and manage blacklist
                                      actions. Exact admin/staff
                                      permission separation remains open.
  -----------------------------------------------------------------------

### 4.1 Authentication

-   Users will sign in using their university Google account.
-   The intended account domain is `@kmutnb.ac.th`.
-   The team confirmed this approach for the production system.
-   The exact authentication provider/configuration and account
    eligibility rules must be validated before implementation.

### 4.2 User visibility

-   Students should see their own booking information.
-   The system should show general queue availability information to
    students.
-   Whether students can see other users' identities or detailed booking
    records has not been specified. Do not expose other users' personal
    information by default.

## 5. Platform and Technical Direction

  -----------------------------------------------------------------------
  Area                                Current requirement / direction
  ----------------------------------- -----------------------------------
  Application                         Responsive Web Application

  Devices                             Desktop, tablet, and mobile

  Database                            Use a database as the system's
                                      primary data store; Google
                                      Spreadsheet should not be the
                                      primary queue database.

  Technology stack                    Not selected yet.

  Languages                           The team may select different
                                      programming languages for different
                                      system areas where justified by
                                      suitability and performance. A
                                      single language may still be
                                      preferable where it reduces
                                      integration and maintenance costs.

  Prototype deployment                A website/domain controlled by the
                                      project team.

  Production deployment               Intended to use a university domain
                                      under `kmutnb.ac.th`; hosting and
                                      domain approval are not yet
                                      confirmed.

  Expected daily usage                Approximately 500--600 users per
                                      day.

  Users per session/round             Approximately 50--60 users.

  Website visitors                    May be higher than the number of
                                      users who actually book or attend.
  -----------------------------------------------------------------------

The system should be designed with concurrent traffic in mind,
especially when many students check queue availability at the same time.
Actual peak concurrent users and performance targets have not yet been
measured.

## 6. Current Operational Workflow

The current process, as described by the team:

1.  A student arrives at the gym, often around 10 minutes before the
    relevant time.
2.  During busy periods, the student waits in person. Queue-jumping may
    occur.
3.  Students form their own waiting line.
4.  A staff member distributes a physical queue ticket.
5.  The student exchanges their university student ID card to receive
    the ticket.
6.  The student waits for their turn and uses the gym.
7.  When finished, the student returns the ticket according to the gym's
    current process.

The team indicated that the gym already defines its operating/session
timetable. Defining the gym's opening hours and session schedule is
outside the team's intended scope unless later required for integration.

## 7. Queue and Booking Rules

### 7.1 Booking model

**Confirmed direction:**

-   The system is for booking access to the gym room, not individual
    exercise machines or equipment.
-   Online advance booking is intended to be restricted to the currently
    relevant booking/session process; students should not reserve
    arbitrary future sessions in advance.
-   The reason given is that staff must check a student's attire before
    allowing gym access.
-   A user may hold only one booking for one session at a time.
-   A user cannot book the next session while their current session is
    still active.
-   After the current session has ended **and** the user has returned
    their physical ticket, the user may book a subsequent session.
-   Booking eligibility must be enforced on the backend, including
    protection against duplicate or simultaneous booking attempts.

### 7.2 Physical ticket and student ID exchange

-   Online booking does not remove the physical on-site process.
-   A student with an online booking must still arrive, present their
    student ID, and exchange it for the physical queue ticket.
-   Staff check the student's identity using the student ID, as in the
    current process.
-   The exact interaction between a digital booking confirmation, the
    physical ticket inventory, and the student ID held by staff needs to
    be specified in the detailed workflow.

### 7.3 Queue ordering

-   The intended queue principle is First Come, First Served (FCFS).
-   The system should prevent queue-jumping and maintain a reliable
    ordering.
-   There are 30 physical tickets.
-   The number of people who can wait is not necessarily limited to 30,
    because people may wait outside the room. The 30-ticket limit and
    the number of digital waiting-list entries must be treated as
    separate concepts.
-   If a ticket/opportunity becomes available while the current round is
    still being served, the next eligible person in that same round
    should be considered before moving the opportunity to a later round.
    The exact ticket-allocation state transitions still need to be
    specified.

### 7.4 Early completion and released opportunities

-   A person may finish before using the full allotted time.
-   The current process may not reliably pass the released opportunity
    to someone waiting in the same round.
-   The intended system should manage released opportunities in an
    orderly way and notify users when a queue becomes available.
-   The exact rule for how an early-returned ticket is reallocated must
    be validated with gym operations.

### 7.5 Backup queue

-   The current process does not have an online backup-queue system.
-   The new system should support a backup/waiting queue.
-   Detailed rules are not yet confirmed, including when a user enters
    the backup queue, how priority is assigned, how an available place
    is offered, and how long the user has to accept it.

## 8. Real-Time Queue Information

The system should provide timely/real-time updates for:

-   Number of available queue places/tickets.
-   Number of people currently using the gym.
-   Number of people waiting.
-   Estimated waiting time.
-   Queue/session availability and relevant changes.

When a booking is cancelled, a ticket is returned, or a place becomes
available, the system should update the relevant queue information and
notify affected users promptly.

The exact real-time technology and service-level target have not been
selected.

### 8.1 Equipment condition

The system should also display whether equipment is broken, damaged, or
otherwise unavailable due to a condition issue.

This is a separate concept from live queue occupancy: - Queue status
describes booking/occupancy availability. - Equipment condition
describes whether an item is damaged or needs attention.

The project scope is not to allocate bookings to individual machines.
Equipment-condition information is an additional information feature.
Who reports and approves equipment-condition changes remains to be
decided.

## 9. Cancellation, Arrival, and No-Show Policies

### 9.1 Cancellation

-   Users may cancel a booking only before a configured cutoff time
    ahead of the session start.
-   The default cancellation cutoff is 10 minutes before the session
    begins.
-   Admin can configure this cutoff.
-   After the cutoff, users cannot cancel through the normal user
    workflow.
-   The system may notify users as their session/turn approaches.

### 9.2 Grace period for arrival

-   Admin can configure the allowed late-arrival grace period.
-   Arrival within the configured grace period is not considered a
    violation.
-   Arrival later than the configured grace period is treated as a
    no-show.
-   A previously mentioned example of five minutes was illustrative; the
    actual configured value is not yet confirmed.

### 9.3 No-show handling

-   If a user does not arrive within the permitted grace period, the
    booking is treated as a no-show.
-   The released place/ticket should be offered to an eligible person
    waiting in the same round, where applicable.
-   The system should make the availability change visible and notify
    relevant users.
-   The exact on-site confirmation mechanism used to decide whether a
    user has arrived must be defined.

### 9.4 Progressive online-booking suspension

The team is considering the following escalating penalty for repeated
no-shows:

  Offence level    Proposed online booking suspension
  ---------------- ------------------------------------
  First offence    1 week
  Second offence   2 weeks
  Third offence    1 month

-   A user under online-booking suspension may still book in person
    (walk-in).
-   A further offence after the previous suspension has ended advances
    to the next penalty level.
-   The policy is distinct from a gym blacklist.
-   The team has described this policy, but final approval and exact
    counting/reset rules should be confirmed with gym management.

## 10. User Status and Blacklist

Three distinct user states are required conceptually:

  State              Online booking                      Walk-in booking   Gym access
  ------------------ ----------------------------------- ----------------- -------------
  Normal             Allowed, subject to booking rules   Allowed           Allowed
  Online-suspended   Not allowed                         Allowed           Allowed
  Blacklisted        Not allowed                         Not allowed       Not allowed

### 10.1 Blacklist policy

**Confirmed meaning:** Blacklist means a person is banned from using the
gym entirely.

-   Blacklisting is decided and managed directly by authorized gym
    staff, not automatically by the no-show penalty mechanism.
-   An example reason is deliberately damaging gym equipment.
-   A blacklisted person must not be able to use the gym through either
    online booking or walk-in.
-   The system must enforce the blacklist when checking booking/access
    eligibility.

### 10.2 Blacklist administration

The system should support authorized staff/admin actions to:

-   Add a user to the blacklist.
-   Record the reason.
-   Record who applied the blacklist and when.
-   Remove the blacklist when authorized.
-   Preserve a history of blacklist and removal actions.

The exact approval process, duration model, appeal process, and role
permissions are not yet specified.

## 11. Notifications

-   The preferred notification channel is the website (in-app/web
    notification).
-   The system should notify users when their turn is approaching.
-   The system should notify relevant users when queue availability
    changes.
-   The system should notify users about relevant booking changes.
-   Email notification is not currently the selected primary channel.
-   Notification timing, delivery guarantees, and whether browser push
    notifications are required remain open.

## 12. Administration

Admin should be able to manage bookings and queue information, including
actions such as:

-   Cancel a booking.
-   Change a booking or queue status.
-   Reorder a queue when operationally necessary.
-   Configure the cancellation cutoff.
-   Configure the late-arrival grace period.
-   Manage blacklist status.
-   Manage equipment-condition information, if assigned to the admin
    role.

Administrative changes should be recorded in an audit history,
especially changes that affect booking order, eligibility, penalties,
and access.

The precise division between staff and admin permissions remains to be
finalized.

## 13. History, Analytics, and Audit

The system should retain history for:

-   Bookings.
-   Cancellations.
-   No-shows.
-   Penalties and online suspensions.
-   Blacklist and removal actions.
-   Ticket returns and relevant queue state changes.
-   Administrative changes.

The team also explicitly wants to record the number of visits/accesses
to website pages. The exact analytics scope remains open, for example: -
Page views. - Unique visitors. - Visits by date/time. - Queue-status
page traffic. - Admin dashboard access.

Analytics should be designed with appropriate privacy controls and
should not expose personal data unnecessarily.

## 14. Internationalization

-   The website must support Thai and English.
-   Additional languages may be added in the future.
-   User-facing text should be designed so that translations can be
    added without rewriting application logic.
-   The default language and language-selection behavior have not yet
    been specified.

## 15. Initial Business Rules Register

  -----------------------------------------------------------------------
  ID                      Business rule           Status
  ----------------------- ----------------------- -----------------------
  BR-01                   Booking is for gym-room Confirmed
                          access, not individual  
                          equipment.              

  BR-02                   FCFS is the intended    Confirmed
                          queue-ordering          
                          principle.              

  BR-03                   A user may hold only    Confirmed
                          one session booking at  
                          a time.                 

  BR-04                   A user cannot book the  Confirmed
                          next session while the  
                          current session is      
                          active.                 

  BR-05                   The current session     Confirmed
                          must end and the        
                          physical ticket must be 
                          returned before another 
                          booking is allowed.     

  BR-06                   Online booking users    Confirmed
                          must still present      
                          their student ID and    
                          exchange it for a       
                          physical ticket.        

  BR-07                   The default             Confirmed
                          cancellation cutoff is  
                          10 minutes before       
                          session start.          

  BR-08                   Admin can configure the Confirmed
                          cancellation cutoff.    

  BR-09                   Admin can configure the Confirmed
                          late-arrival grace      
                          period.                 

  BR-10                   Arrival within the      Confirmed
                          grace period is not a   
                          no-show.                

  BR-11                   Arrival after the grace Confirmed
                          period is a no-show.    

  BR-12                   No-show places should   Confirmed direction;
                          be returned to the      workflow to refine
                          eligible waiting queue  
                          for the same round,     
                          where applicable.       

  BR-13                   Progressive             Policy pending final
                          online-booking          approval
                          suspension is proposed  
                          for repeated no-shows.  

  BR-14                   Online-suspended users  Confirmed
                          may still book in       
                          person.                 

  BR-15                   Blacklist prohibits all Confirmed
                          gym access, including   
                          online and walk-in.     

  BR-16                   Blacklist is            Confirmed
                          administered by         
                          authorized staff, not   
                          automatically by the    
                          no-show penalty system. 

  BR-17                   Queue availability and  Confirmed
                          queue counts should     
                          update in real time.    

  BR-18                   Equipment condition is  Confirmed
                          separate from live      
                          queue occupancy.        

  BR-19                   The website should      Confirmed
                          provide Thai and        
                          English, with possible  
                          future languages.       

  BR-20                   Website page            Confirmed direction;
                          access/traffic should   metrics to define
                          be recorded.            
  -----------------------------------------------------------------------

## 16. Non-Functional Requirements and Quality Attributes

The following are current quality goals, not yet measurable acceptance
criteria:

-   **Usability:** Students should be able to check queue status and
    manage their booking conveniently from a phone.
-   **Responsiveness:** The web interface should adapt to mobile,
    tablet, and desktop screens.
-   **Performance:** The system should support approximately 500--600
    users per day, around 50--60 users per session, and potentially more
    visitors checking pages.
-   **Consistency:** Concurrent booking attempts must not create
    duplicate bookings or exceed available ticket capacity.
-   **Real-time behavior:** Queue status should update promptly after
    relevant events.
-   **Security:** Authentication and authorization must be enforced on
    the server.
-   **Privacy:** Students should not see other users' private booking or
    identity information without a valid operational reason.
-   **Maintainability:** The system should be structured for ongoing
    development by a six-person team.
-   **Extensibility:** The design should allow future features and
    additional languages.
-   **Auditability:** Important administrative and eligibility changes
    should be traceable.

Quantitative performance targets, uptime requirements, backup/recovery
objectives, and security standards still need to be defined.

## 17. Open Questions and Decisions Required

These items should be resolved before treating the requirements as
implementation-ready:

### Queue operations

1.  What exactly defines a session/round, and what are its start/end
    times?
2.  What does the stated Prime Time duration of approximately 40 minutes
    represent?
3.  How is the current-round waiting order established and timestamped?
4.  How should the 30 physical tickets map to online bookings and the
    waiting list?
5.  When a ticket is returned early, exactly how is it offered to the
    next person in the same round?
6.  How does the backup queue work, including acceptance timeout and
    priority?
7.  How does staff confirm arrival and attire eligibility?
8.  What happens if a user has booked online but fails the attire check?

### Policies and permissions

9.  Is the progressive no-show penalty policy approved? How are offences
    counted, and do levels reset after a defined period?
10. Can staff override a no-show or penalty when there is a valid
    reason?
11. Who can change queue order, and under what circumstances?
12. What is the distinction between staff and admin permissions?
13. Are university personnel allowed to book, or is the system
    student-only?
14. What are the blacklist removal and review rules?

### Notifications and data

15. Are website notifications sufficient, or are browser push
    notifications also expected?
16. Which equipment-condition roles can report, approve, and resolve a
    damaged-equipment status?
17. Which website analytics metrics are required, and how long should
    they be retained?
18. What personal and booking data may be visible to staff and other
    users?

### Technical and operational

19. What peak concurrent-user target should be used for load testing?
20. What hosting, database, backup, and recovery constraints apply?
21. Has the university approved use of a production subdomain under
    `kmutnb.ac.th`?
22. What accessibility, privacy, and security requirements does the
    university impose?

## 18. Suggested Next Engineering Deliverables

Once the open questions are validated, the project can proceed in this
order:

1.  Finalize operational workflows with gym staff.
2.  Produce a formal Software Requirements Specification (SRS).
3.  Define user stories and acceptance criteria.
4.  Create use-case and activity diagrams.
5.  Model queue states, booking states, ticket lifecycle, and user
    eligibility.
6.  Design the database schema and transaction/concurrency rules.
7.  Compare technology stacks against the team's skills and project
    constraints.
8.  Define API contracts and frontend/backend responsibilities.
9.  Split implementation work across the six team members.
10. Create a test plan, including concurrency, no-show, cancellation,
    blacklist, and queue-reallocation scenarios.

------------------------------------------------------------------------

## Appendix A --- Important Terminology

  -----------------------------------------------------------------------
  Term                                Meaning in this project
  ----------------------------------- -----------------------------------
  Session / Round                     A scheduled period in which users
                                      may access the gym.

  Queue ticket                        The physical ticket distributed by
                                      gym staff after student-ID
                                      exchange.

  Online booking                      A digital reservation/queue claim
                                      made through the web application.

  Walk-in                             On-site booking without using
                                      online booking.

  Backup queue                        A waiting mechanism for users who
                                      can take a place when it becomes
                                      available.

  No-show                             A user who does not arrive within
                                      the configured grace period.

  Grace period                        Admin-configurable time allowed
                                      after the expected arrival/session
                                      start before a no-show is recorded.

  Online suspension                   Temporary restriction on online
                                      booking; walk-in remains allowed.

  Blacklist                           Staff-administered ban from all gym
                                      use, including walk-in.

  Equipment condition                 Information about whether equipment
                                      is damaged or unavailable, separate
                                      from queue occupancy.

  FCFS                                First Come, First Served; the
                                      intended queue ordering principle.
  -----------------------------------------------------------------------

## Appendix B --- Scope Cautions

-   Do not assume the 30 physical tickets mean only 30 people can be
    represented in the digital waiting list.
-   Do not treat equipment as individually bookable; the current scope
    is access to the gym room.
-   Do not treat online suspension and blacklist as equivalent.
-   Do not automatically release a user's next-booking eligibility
    merely because a session ended; ticket return is also required.
-   Do not treat Google Spreadsheet as the primary database.
-   Do not assume the production university domain or hosting has
    already been approved.
-   Do not treat the proposed progressive penalty schedule as final
    until gym management confirms it.
