import prisma from "../../src/config/prismaClient";
import bcrypt from 'bcrypt';

async function main() {
    try {
        const plainPasswordSuperAdmin = "Mangrove@123456";
        const plainPasswordAdmin = "dev@123";
        const hashedPasswordSuperAdmin = await bcrypt.hash(plainPasswordSuperAdmin, 10);
        const hashedPasswordAdmin = await bcrypt.hash(plainPasswordAdmin, 10);
        const domain = `${Date.now()}`;

        const clientData = {
            domain: domain,
            company: "Mangrove Studio",
            location: "Phnom Penh",
            phone_number: "123456789",
            name: "Mangrove",
            plan: "Basic",
            limited_contact: 'Unlimited',
            amount: 0,
            limited_storage: 'Unlimited',
            type_storage: "GB",
            revenue: 0,
            status: "Active",
            due_date: null,
            auto_block: false,
            limited_user: 'Unlimited',
            deal_tracking: 'Unlimited',
            limited_pipeline: 'Unlimited',
            library_storage: 'Unlimited',
            is_block: false
            
        };

        const client = await prisma.client.upsert({
            where: { domain: clientData.domain },
            update: {},
            create: clientData,
        });

        const clientStorage = {
            client_id: client.id,
            user_usage: '0',
            pipeline_usage: '0',
            contact_usage: '0',
            deal_usage: '0',
            library_usage: '0',
            storage_usage: '0',
            type_storage: 'GB'
        };

        await prisma.client_Usage.create({ data: clientStorage });

        const usersToCreate = [
            {
                email: "mangrove.superadmin@gmail.com",
                password_hash: hashedPasswordSuperAdmin,
                name: "Mangrove SuperAdmin",
                avatar_url: "",
                role: "super_admin",
                company: "Mangrove Studio"
            },
            {
                email: "mangrove.admin@gmail.com",
                password_hash: hashedPasswordAdmin,
                name: "Mangrove Admin",
                avatar_url: "",
                role: "admin",
                client_id: client.id,
                domain: client.domain,
                company: "Mangrove Studio"
            }
        ]

        let adminUser: any = null;

        for (const userData of usersToCreate) {

            const checkedUser = await prisma.users.findUnique({ where: { email: userData.email }});
            if (checkedUser) {
                console.log(`User already exists: ${checkedUser.email}`);
                if (checkedUser.role === "admin") {
                    adminUser = checkedUser;
                }
                continue;
            }
            const created = await prisma.users.create({ data: userData });
            if (created.role === "admin") {
                adminUser = created;
            }
            
        };
        if (adminUser) {
            const pipelineStages = [ 
                {
                    domain: client.domain,
                    client_id: client.id,
                    user_id: adminUser.id,
                    role: "admin",
                    name: "Won",
                    color: "bg-stage-orange-light text-stage-orange-text",
                    probability: 100,
                    is_permanent: true,
                },
                {
                    domain: client.domain,
                    client_id: client.id,
                    user_id: adminUser.id,
                    role: "admin",
                    name: "Lost",
                    color: "bg-stage-blue-light text-stage-blue-text", 
                    probability: 0,
                    is_permanent: true,
                }
            ]
            for (const stage of pipelineStages) {
                const exists = await prisma.pipeline_Stages.findFirst({ where: { name: stage.name, client_id: client.id }});
                if (!exists) {
                    await prisma.pipeline_Stages.create({ data: stage });
                    console.log(`Pipeline stage created: ${stage.name}`);
                } else {
                    console.log(`Pipeline stage already exists: ${stage.name}`);
                }
            }
        }

    } catch (err: any) {
        console.error("Error inserting user:", err.message);
    } finally {
        await prisma.$disconnect();
    }
}

main();
