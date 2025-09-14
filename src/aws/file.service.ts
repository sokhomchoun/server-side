import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import { s3 } from './s3.service';
import { Upload } from '@aws-sdk/lib-storage'; 

interface UploadOptions {
    folder: string; 
    filename?: string; 
}

// UPLOAD FILE TO AWS
export const uploadFileToS3 = async (file: Express.Multer.File, options: UploadOptions) => {

    const bucket = process.env.S3_BUCKET_NAME!;
    const { folder, filename } = options;
    const safeFolder = folder.replace(/[^a-zA-Z0-9-_]/g, "_");
    const safeFilename = filename
        ? filename.replace(/[^a-zA-Z0-9-_.]/g, "_")
        : file.originalname.replace(/[^a-zA-Z0-9-_.]/g, "_");

    const key = `${safeFolder}/${safeFilename}`;

    const upload = new Upload({
        client: s3,
        params: {
            Bucket: bucket,
            Key: key,
            Body: file.buffer,
            ContentType: file.mimetype,
        },
    });
    await upload.done();

    return `https://${bucket}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
};

// DELETE FILE FROM AWS
export const deletedFileFromS3 = async (fileUrl: string) => {
    const bucket = process.env.S3_BUCKET_NAME!;
    try {
        const url = new URL(fileUrl);
        const key = decodeURIComponent(url.pathname.slice(1));

        const command = new DeleteObjectCommand({
            Bucket: bucket,
            Key: key,
        });

        await s3.send(command);
    } catch (err) {
        console.error(`Failed to delete from S3: ${fileUrl}`, err);
        throw err;
    }
};
