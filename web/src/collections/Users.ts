import type { Access, CollectionConfig } from 'payload'

const isOwner: Access = ({ req }) => req.user?.role === 'owner'

const isOwnerOrSelf: Access = ({ req }) => {
  if (req.user?.role === 'owner') return true
  if (req.user) {
    return {
      id: {
        equals: req.user.id,
      },
    }
  }
  return false
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  auth: {
    cookies: {
      sameSite: 'Lax',
      secure: process.env.NODE_ENV === 'production',
    },
  },
  access: {
    create: isOwner,
    read: isOwnerOrSelf,
    update: isOwnerOrSelf,
    delete: isOwner,
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation === 'create') {
          // Ensure the first user registered in /admin is always bootstrapped as owner.
          const { totalDocs } = await req.payload.count({
            collection: 'users',
            overrideAccess: true,
          })
          if (totalDocs === 0) {
            return { ...data, role: 'owner' }
          }
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'staff',
      saveToJWT: true,
      access: {
        update: ({ req }) => req.user?.role === 'owner',
      },
      options: [
        { label: 'Owner', value: 'owner' },
        { label: 'Staff', value: 'staff' },
      ],
    },
  ],
}
