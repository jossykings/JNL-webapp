## Problem

- this project is been writing using express, and vanila javascript, making the application not scaleable and hard ton work with, no frontend framework, and it making use of gaint javascript files

## Goals

- change the entire project from express to nextjs, typescript
- make use shadcn ui component
- tailwind css for stayling,
- set up color token in global.css sufin --color-jnl-color brand
- extract brand color from the exsisting project
- ensure ui are consistence are maintain
- UI design should remain same has exisiting
- use component base architecture
- user react-form-hook, zod for validation, zustand for state management

backend

- use prisma ORM, with postgresql,
- create docker compose for db

data flow architecture

- all page should be server component
- and page should be use to fetch the initial data
- cause use useEffect to update state by send request to api/ to lastest update
