const dateFormat = new Intl.DateTimeFormat('en-US', {
	dateStyle: 'long',
	timeZone: 'UTC'
});

export const blogDate = (isoDate: string) => dateFormat.format(new Date(isoDate));
